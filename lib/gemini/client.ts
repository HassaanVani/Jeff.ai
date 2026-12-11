import { GoogleGenAI, type Part, type Schema } from "@google/genai";
import { extractTextFromPDF } from "../pdf";
import {
    buildAnalysisPrompt,
    buildGenerationPrompt,
    buildRepairPrompt,
    buildVerificationPrompt,
    ANALYSIS_SCHEMA,
    EXAM_SCHEMA,
    REPAIR_SCHEMA,
    VERIFICATION_SCHEMA,
} from "./prompts";
import { validateAnalysis, validateExam } from "./validation";
import { clampQuestionCount, type ExamGuidance } from "../exam-guidance";
import { validateAnalysis as validateAnalysisRequest } from "../request-validation";
import { makeBlueprintHarder, normalizeBlueprint } from "../jeff/blueprint";
import { resolveDocumentRole } from "../jeff/document-role";
import { inspectOriginality } from "../jeff/originality";
import { getGeminiApiVersion, getGeminiSamplingConfig, getModelHierarchy } from "./config.mjs";
import { DEFAULT_THINKING_LEVEL, ModelDeadlineError, ModelRunner } from "./models";
import type {
    DocumentProfile,
    DocumentRole,
    EvidenceBackedObservation,
    ExamBlueprint,
    ExamForecast,
    ExamIssue,
    GenerationTrace,
    SolutionVerification,
} from "../jeff/types";

// ---------------------------------------------------------------------------
//  Public types (unchanged — consumed by the rest of the app)
// ---------------------------------------------------------------------------

export interface AnalysisResult {
    topics: TopicDistribution[];
    styleObservations: string[];
    questionStyle: QuestionStyle;
    instructorTendencies: string[];
    difficultyLevel: string;
    recommendations: string[];
    detectedQuestionCount?: number;
    documentProfiles?: DocumentProfile[];
    observations?: EvidenceBackedObservation[];
    forecast?: ExamForecast;
    blueprint?: ExamBlueprint;
}

export interface TopicDistribution {
    topic: string;
    percentage: number;
    subtopics: string[];
}

export interface QuestionStyle {
    questionTypes: { type: string; frequency: number }[];
    prefersSituational: boolean;
    formatNotes: string[];
    commonPatterns: string[];
}

export interface GeneratedExam {
    title: string;
    instructions: string;
    totalPoints: number;
    timeLimit: string;
    formatNotes?: string;
    questions: ExamQuestion[];
    unverifiedQuestionNumbers?: number[];
}

export interface ExamQuestion {
    number: number;
    points: number;
    type: "multiple-choice" | "short-answer" | "free-response" | "calculation";
    question: string;
    options?: string[];
    correctAnswer?: string;
    solution: string;
    rationalization: string;
    relatedTopics: string[];
}

// ---------------------------------------------------------------------------
//  Model configuration
// ---------------------------------------------------------------------------

interface ModelOptions {
    responseSchema: Schema;
    maxOutputTokens?: number;
    timeoutMs?: number;
}

const MODEL_ATTEMPT_TIMEOUT_MS = 45_000;
const DEFAULT_MODEL_BUDGET_MS = 240_000;

function modelDeadline(deadlineAt?: number): number {
    return deadlineAt ?? Date.now() + DEFAULT_MODEL_BUDGET_MS;
}

function remainingModelTime(deadlineAt: number, timeoutMs: number): number {
    const remaining = deadlineAt - Date.now();
    if (remaining < 2_000) {
        throw new ModelDeadlineError();
    }
    return Math.min(timeoutMs, remaining);
}

export interface ModelExecutionMetadata {
    provider: "google";
    id: string;
    usage: unknown;
}

function normalizeAnalysisResult(analysis: AnalysisResult): AnalysisResult {
    if (typeof analysis.difficultyLevel === "string" && analysis.difficultyLevel.trim().length > 100) {
        const shortened = analysis.difficultyLevel.trim().slice(0, 97);
        const lastSpace = shortened.lastIndexOf(" ");
        analysis.difficultyLevel = `${shortened.slice(0, lastSpace > 60 ? lastSpace : 97).trimEnd()}...`;
    }
    if (analysis.detectedQuestionCount !== undefined) {
        analysis.detectedQuestionCount = clampQuestionCount(analysis.detectedQuestionCount);
    }
    if (analysis.blueprint) {
        analysis.blueprint = normalizeBlueprint(analysis, analysis.blueprint.topLevelQuestionCount);
        analysis.detectedQuestionCount = analysis.blueprint.topLevelQuestionCount;
    }
    const validation = validateAnalysis(analysis);
    if (!validation.valid) {
        throw new Error(`Analysis contract rejected the response: ${validation.issues.join("; ")}`);
    }
    return { ...validateAnalysisRequest(analysis), forecast: analysis.forecast };
}

function getClient(model: string): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Gemini API key is not configured");
    return new GoogleGenAI({ apiKey, apiVersion: getGeminiApiVersion(model) });
}

async function generateStructured(
    model: string,
    prompt: string,
    fileParts: Part[],
    opts: ModelOptions,
    deadlineAt: number
): Promise<{ text: string; execution: ModelExecutionMetadata }> {
    const timeout = remainingModelTime(deadlineAt, opts.timeoutMs ?? MODEL_ATTEMPT_TIMEOUT_MS);
    const response = await getClient(model).models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }, ...fileParts] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: opts.responseSchema,
            thinkingConfig: { thinkingLevel: DEFAULT_THINKING_LEVEL },
            ...getGeminiSamplingConfig(model, 0.2),
            maxOutputTokens: opts.maxOutputTokens ?? 12000,
            httpOptions: { timeout, retryOptions: { attempts: 1 } },
        },
    });
    const finishReason = response.candidates?.[0]?.finishReason;
    if (finishReason && finishReason !== "STOP") {
        throw new Error(`Gemini stopped before completing structured output (${finishReason})`);
    }
    if (!response.text) throw new Error("Gemini returned an empty response");
    return {
        text: response.text,
        execution: {
            provider: "google",
            id: model,
            usage: response.usageMetadata ?? null,
        },
    };
}

// ---------------------------------------------------------------------------
//  File processing — PDF text extraction + image passthrough
// ---------------------------------------------------------------------------

export function fileToGenerativePart(base64Data: string, mimeType: string): Part {
    return {
        inlineData: {
            data: base64Data,
            mimeType,
        },
    };
}

/**
 * Process uploaded files into Gemini-compatible Parts.
 * - PDFs: always sent as inlineData (multimodal) so the model sees diagrams,
 *   formatting, and images. Text is additionally extracted for prompt context.
 * - Images: sent as inlineData (Gemini handles image interpretation natively).
 *
 * Returns { parts, extractedText } — extractedText is the concatenated PDF text
 * which can be injected into prompts for supplementary context.
 */
export async function processFiles(
    files: { base64: string; mimeType: string; name?: string; role?: DocumentRole }[],
    textOnlyMode: boolean = false
): Promise<{ parts: Part[]; extractedText: string }> {
    const parts: Part[] = [];
    const textChunks: string[] = [];

    for (const file of files) {
        const name = file.name || "Untitled upload";
        const resolved = resolveDocumentRole(name, file.role);
        const header = `DOCUMENT: ${name}\nROLE: ${resolved.role}\nROLE SOURCE: ${resolved.roleSource}`;
        if (file.mimeType === "application/pdf") {
            const text = await extractTextFromPDF(file.base64);
            const hasText = text.length > 0;

            if (hasText) {
                textChunks.push(`${header}\n\n${text}`);
                if (textOnlyMode) {
                    // Fast mode: only send the extracted text, drop visual context
                    parts.push({ text: `${header}\n\n${text}` });
                    continue;
                }
            }

            // Standard mode or fallback: send the original file as inlineData
            // preserves diagrams, images, formatting, and visual layout.
            parts.push({ text: header });
            parts.push(fileToGenerativePart(file.base64, file.mimeType));
        } else {
            // Images always go through as inlineData
            parts.push({ text: header });
            parts.push(fileToGenerativePart(file.base64, file.mimeType));
        }
    }

    return { parts, extractedText: textChunks.join("\n\n") };
}

// ---------------------------------------------------------------------------
//  Analysis
// ---------------------------------------------------------------------------

export async function analyzeDocuments(
    fileParts: Part[],
    textContent?: string,
    guidance?: ExamGuidance,
    onModelExecution?: (metadata: ModelExecutionMetadata) => void,
    deadlineAt?: number
): Promise<AnalysisResult> {
    const prompt = buildAnalysisPrompt(textContent, guidance);
    const modelOpts: ModelOptions = { responseSchema: ANALYSIS_SCHEMA };
    const deadline = modelDeadline(deadlineAt);

    const runner = new ModelRunner(getModelHierarchy());
    return runner.run(async (model) => {
        const result = await generateStructured(model, prompt, fileParts, modelOpts, deadline);
        const analysis = normalizeAnalysisResult(JSON.parse(result.text) as AnalysisResult);
        onModelExecution?.(result.execution);
        return analysis;
    });
}

// ---------------------------------------------------------------------------
//  Generation
// ---------------------------------------------------------------------------

export async function generateExam(
    fileParts: Part[],
    analysis: AnalysisResult,
    options?: {
        numQuestions?: number;
        examTitle?: string;
        timeLimit?: string;
        totalPoints?: number;
        verifySolutions?: boolean;
        harderThanExpected?: boolean;
    },
    guidance?: ExamGuidance,
    onModelExecution?: (metadata: ModelExecutionMetadata) => void,
    sourceText: string = "",
    deadlineAt?: number
): Promise<{ exam: GeneratedExam; validation: ReturnType<typeof validateExam>; blueprint: ExamBlueprint; trace: GenerationTrace }> {
    const requestedCount = clampQuestionCount(
        guidance?.exactQuestionCount ?? options?.numQuestions ?? analysis.detectedQuestionCount ?? 10
    );
    const parsedTime = options?.timeLimit?.match(/\d+/)?.[0];
    const predictedBlueprint = normalizeBlueprint(analysis, requestedCount, {
        totalPoints: options?.totalPoints,
        timeLimitMinutes: parsedTime ? Number(parsedTime) : undefined,
    });
    const blueprint = options?.harderThanExpected
        ? makeBlueprintHarder(predictedBlueprint)
        : predictedBlueprint;
    const prompt = buildGenerationPrompt(analysis, blueprint, options, guidance);
    const deadline = modelDeadline(deadlineAt);
    const runner = new ModelRunner(getModelHierarchy());
    let modelCalls = 0;
    const modelIds = new Set<string>();

    const execute = async <T>(
        model: string,
        requestPrompt: string,
        opts: ModelOptions,
        attachments: Part[]
    ): Promise<T> => {
        modelCalls += 1;
        modelIds.add(model);
        const result = await generateStructured(model, requestPrompt, attachments, opts, deadline);
        const value: T = JSON.parse(result.text);
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            throw new Error("Gemini returned an invalid structured response");
        }
        onModelExecution?.(result.execution);
        return value;
    };

    type RepairResponse = {
        metadata: Pick<GeneratedExam, "title" | "instructions" | "totalPoints" | "timeLimit">;
        questionReplacements: ExamQuestion[];
    };

    const normalizeDraft = (exam: GeneratedExam): GeneratedExam => {
        if (!Array.isArray(exam.questions)) throw new Error("Gemini returned no question list");
        const byNumber = new Map(exam.questions.map((question) => [question.number, question]));
        const hasEverySlot = blueprint.slots.every((slot) => byNumber.has(slot.number));
        const complete = exam.questions.length === requestedCount;
        const questions = complete && hasEverySlot
            ? [...exam.questions].sort((first, second) => first.number - second.number)
            : exam.questions;

        return {
            ...exam,
            totalPoints: blueprint.totalPoints,
            timeLimit: `${blueprint.timeLimitMinutes} minutes`,
            questions: questions.map((question, index) => {
                const number = complete ? index + 1 : question.number;
                const slot = blueprint.slots[number - 1];
                const correctAnswer = question.type === "multiple-choice"
                    ? question.correctAnswer?.trim().toUpperCase() ?? ""
                    : "";
                return {
                    ...question,
                    number,
                    points: slot?.points ?? question.points,
                    correctAnswer,
                };
            }),
        };
    };

    const repairExam = async (
        model: string,
        exam: GeneratedExam,
        issues: ExamIssue[],
        disputes: SolutionVerification[] = []
    ): Promise<GeneratedExam> => {
        const repair = await execute<RepairResponse>(
            model,
            buildRepairPrompt(exam, blueprint, issues, disputes),
            { responseSchema: REPAIR_SCHEMA, timeoutMs: 55_000 },
            []
        );
        if (!Array.isArray(repair.questionReplacements) || !repair.metadata) {
            throw new Error("Gemini returned an incomplete exam repair");
        }
        const targets = new Set(disputes.map((item) => item.questionNumber));
        const replacements = new Map(repair.questionReplacements
            .filter((question) => targets.size === 0 || targets.has(question.number))
            .map((question) => [question.number, question]));
        if ([...targets].some((number) => !replacements.has(number))) {
            throw new Error("Gemini omitted a question with a reported solution dispute");
        }
        const existing = new Map(exam.questions.map((question) => [question.number, question]));
        return normalizeDraft({
            ...exam,
            ...repair.metadata,
            questions: blueprint.slots.map((slot) => {
                const question = replacements.get(slot.number) ?? existing.get(slot.number);
                if (!question) throw new Error(`Repair omitted missing question ${slot.number}`);
                return question;
            }),
        });
    };

    const verify = async (model: string, exam: GeneratedExam, numbers: number[]) => {
        if (numbers.length === 0) return [];
        try {
            const response = await execute<{ results: SolutionVerification[] }>(
                model,
                buildVerificationPrompt(exam, numbers),
                { responseSchema: VERIFICATION_SCHEMA, maxOutputTokens: 8_000, timeoutMs: 30_000 },
                []
            );
            if (!Array.isArray(response.results)) throw new Error("Gemini omitted verification results");
            const results = new Map<number, SolutionVerification>();
            for (const result of response.results) {
                if (!result || !numbers.includes(result.questionNumber) ||
                    !["verified", "disputed", "unverifiable"].includes(result.status) ||
                    !Array.isArray(result.issues)) continue;
                // A duplicate approval must never overwrite a reported problem.
                if (result.status !== "verified" || !results.has(result.questionNumber)) {
                    results.set(result.questionNumber, result);
                }
            }
            return [...results.values()];
        } catch (error) {
            if (options?.verifySolutions === true) throw error;
            console.warn("Independent exam verification unavailable", {
                model,
                errorType: error instanceof Error ? error.name : typeof error,
            });
            return [];
        }
    };

    return runner.run(async (model) => {
        let exam = normalizeDraft(await execute<GeneratedExam>(
            model, prompt, {
                responseSchema: EXAM_SCHEMA,
                maxOutputTokens: Math.max(12_000, requestedCount * 1_100),
                timeoutMs: 75_000,
            }, fileParts
        ));
        const validationIssues: ExamIssue[] = [];
        const originalityWarnings: ExamIssue[] = [];
        const inspect = (draft: GeneratedExam) => {
            const validation = validateExam(draft, blueprint);
            const originality = inspectOriginality(draft, sourceText);
            validationIssues.push(...validation.structuredIssues);
            originalityWarnings.push(...originality);
            return { validation, issues: [...validation.structuredIssues, ...originality] };
        };
        const requireValid = (issues: ExamIssue[]) => {
            if (issues.length) {
                throw new Error(`Exam compiler rejected the draft: ${issues.map((entry) => entry.code).join(", ")}`);
            }
        };

        let review = inspect(exam);
        let repairAttempts = 0;
        if (review.issues.length > 0) {
            exam = await repairExam(model, exam, review.issues);
            repairAttempts += 1;
            review = inspect(exam);
        }
        requireValid(review.issues);

        const expected = options?.verifySolutions === false ? [] : exam.questions
            .filter((question) => question.type !== "multiple-choice")
            .map((question) => question.number);
        let verification = await verify(model, exam, expected);
        const disputes = verification.filter((item) => item.status !== "verified");
        if (disputes.length > 0) {
            exam = await repairExam(model, exam, [], disputes);
            repairAttempts += 1;
            review = inspect(exam);
            requireValid(review.issues);

            const affected = disputes.map((item) => item.questionNumber);
            const rechecked = await verify(model, exam, affected);
            if (!affected.every((number) => rechecked.some(
                (item) => item.questionNumber === number && item.status === "verified"
            ))) {
                throw new Error("Exam compiler could not resolve reported solution disputes");
            }
            verification = [...verification.filter((item) => item.status === "verified"), ...rechecked];
        }

        const unverified = expected.filter((number) => !verification.some((item) => item.questionNumber === number));
        if (unverified.length && options?.verifySolutions === true) {
            throw new Error("Independent solution verification was incomplete");
        }
        // This metadata is set by the pipeline rather than taken from model output.
        const finalExam = { ...exam };
        delete finalExam.unverifiedQuestionNumbers;
        if (unverified.length) finalExam.unverifiedQuestionNumbers = unverified;
        return {
            exam: finalExam,
            validation: review.validation,
            blueprint,
            trace: {
                pipelineVersion: 2 as const,
                repaired: repairAttempts > 0,
                repairAttempts,
                validationIssues,
                verification,
                originalityWarnings,
                modelCalls,
                modelIds: [...modelIds],
            },
        };
    });
}
