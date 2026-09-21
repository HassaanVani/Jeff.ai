import { GoogleGenAI, ThinkingLevel, type Part, type Schema } from "@google/genai";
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
import { makeBlueprintHarder, normalizeBlueprint } from "../jeff/blueprint";
import { resolveDocumentRole } from "../jeff/document-role";
import { inspectOriginality } from "../jeff/originality";
import { getGeminiQuotaKind } from "./quota";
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

const PRIMARY_MODEL = process.env.GEMINI_PRIMARY_MODEL || "gemini-3.6-flash";
const BACKUP_MODEL = process.env.GEMINI_BACKUP_MODEL || "gemini-3.1-pro-preview";

interface ModelOptions {
    responseSchema: Schema;
    thinkingLevel?: ThinkingLevel;
    temperature?: number;
    maxOutputTokens?: number;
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
    return analysis;
}

function getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("Gemini API key is not configured");
    return new GoogleGenAI({ apiKey });
}

async function generateStructured(
    model: string,
    prompt: string,
    fileParts: Part[],
    opts: ModelOptions
): Promise<{ text: string; execution: ModelExecutionMetadata }> {
    const response = await getClient().models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }, ...fileParts] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: opts.responseSchema,
            // Structured exam generation benefits more from usable output space
            // than hidden deliberation. This also makes usage more predictable.
            thinkingConfig: { thinkingLevel: opts.thinkingLevel ?? ThinkingLevel.MINIMAL },
            temperature: opts.temperature ?? 0.2,
            maxOutputTokens: opts.maxOutputTokens ?? 12000,
        },
    });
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
//  Retry with exponential backoff + jitter
// ---------------------------------------------------------------------------

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1000;

function isRetryableError(error: unknown): boolean {
    if (error instanceof Error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("limit: 0") || getGeminiQuotaKind(error) === "daily") return false;
        return (
            msg.includes("503") ||
            msg.includes("429") ||
            msg.includes("500") ||
            msg.includes("overloaded") ||
            msg.includes("resource exhausted") ||
            msg.includes("rate limit")
        );
    }
    return false;
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error;
            if (attempt < MAX_RETRIES && isRetryableError(error)) {
                const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 500;
                console.warn(
                    `Retryable error (attempt ${attempt + 1}/${MAX_RETRIES + 1}), retrying in ${Math.round(delay)}ms:`,
                    error instanceof Error ? error.message : String(error)
                );
                await new Promise((resolve) => setTimeout(resolve, delay));
            } else {
                throw error;
            }
        }
    }
    throw lastError;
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
    onModelExecution?: (metadata: ModelExecutionMetadata) => void
): Promise<AnalysisResult> {
    const prompt = buildAnalysisPrompt(textContent, guidance);
    const modelOpts: ModelOptions = { responseSchema: ANALYSIS_SCHEMA };

    try {
        const result = await withRetry(() => generateStructured(PRIMARY_MODEL, prompt, fileParts, modelOpts));
        onModelExecution?.(result.execution);
        return normalizeAnalysisResult(JSON.parse(result.text) as AnalysisResult);
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        try {
            console.log("Trying backup model...");
            const result = await withRetry(() => generateStructured(BACKUP_MODEL, prompt, fileParts, modelOpts));
            onModelExecution?.(result.execution);
            return normalizeAnalysisResult(JSON.parse(result.text) as AnalysisResult);
        } catch (backupError) {
            const backupMsg = backupError instanceof Error ? backupError.message : String(backupError);
            console.error("Backup model also failed:", backupMsg);
            throw new Error(`Analysis failed: ${errorMsg}`);
        }
    }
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
    sourceText: string = ""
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
    const modelOpts: ModelOptions = { responseSchema: EXAM_SCHEMA, maxOutputTokens: 12000 };
    let modelCalls = 0;
    const modelIds = new Set<string>();

    const execute = async (model: string, requestPrompt: string, opts: ModelOptions, attachments: Part[] = fileParts) => {
        modelCalls += 1;
        modelIds.add(model);
        const result = await withRetry(() => generateStructured(model, requestPrompt, attachments, opts));
        onModelExecution?.(result.execution);
        return result;
    };

    type RepairResponse = {
        metadata: Pick<GeneratedExam, "title" | "instructions" | "totalPoints" | "timeLimit">;
        questionReplacements: GeneratedExam["questions"];
    };

    const applyRepair = (exam: GeneratedExam, repair: RepairResponse): GeneratedExam => {
        const replacements = new Map(repair.questionReplacements.map((question) => [question.number, question]));
        const existing = new Map(exam.questions.map((question) => [question.number, question]));
        return {
            ...exam,
            ...repair.metadata,
            questions: blueprint.slots.map((slot) => {
                const question = replacements.get(slot.number) ?? existing.get(slot.number);
                if (!question) {
                    throw new Error(`Repair omitted missing question ${slot.number}`);
                }
                return question;
            }),
        };
    };

    const repairExam = async (
        model: string,
        exam: GeneratedExam,
        issues: ExamIssue[],
        verification: SolutionVerification[] = []
    ): Promise<GeneratedExam> => {
        const result = await execute(model, buildRepairPrompt(exam, blueprint, issues, verification), {
            responseSchema: REPAIR_SCHEMA,
            thinkingLevel: ThinkingLevel.LOW,
            maxOutputTokens: 12000,
        }, []);
        return applyRepair(exam, JSON.parse(result.text) as RepairResponse);
    };

    const verify = async (model: string, exam: GeneratedExam): Promise<SolutionVerification[]> => {
        if (options?.verifySolutions === false) return [];
        const expectedNumbers = exam.questions
            .filter((question) => question.type !== "multiple-choice")
            .map((question) => question.number);
        if (expectedNumbers.length === 0) return [];
        const byNumber = new Map<number, SolutionVerification>();
        const verifyNumbers = async (numbers: number[]) => {
            const result = await execute(model, buildVerificationPrompt(exam, numbers), {
                responseSchema: VERIFICATION_SCHEMA,
                thinkingLevel: ThinkingLevel.LOW,
                maxOutputTokens: 6000,
            }, []);
            const parsed = JSON.parse(result.text) as { results: SolutionVerification[] };
            for (const entry of parsed.results ?? []) {
                if (numbers.includes(entry.questionNumber)) byNumber.set(entry.questionNumber, entry);
            }
        };
        for (let index = 0; index < expectedNumbers.length; index += 4) {
            await verifyNumbers(expectedNumbers.slice(index, index + 4));
        }
        const missing = expectedNumbers.filter((questionNumber) => !byNumber.has(questionNumber));
        if (missing.length > 0) await verifyNumbers(missing);
        return expectedNumbers.map((questionNumber) => {
            const entry = byNumber.get(questionNumber);
            if (entry && ["verified", "disputed", "unverifiable"].includes(entry.status)) return entry;
            return {
                questionNumber,
                status: "disputed",
                independentAnswer: "",
                issues: [{ type: "unsupported-claim", description: "The verifier omitted this question." }],
            };
        });
    };

    const runPipeline = async (model: string): Promise<{
        exam: GeneratedExam;
        validation: ReturnType<typeof validateExam>;
        trace: GenerationTrace;
    }> => {
        const initial = await execute(model, prompt, modelOpts);
        let exam = JSON.parse(initial.text) as GeneratedExam;
        let validation = validateExam(exam, blueprint);
        let originalityWarnings = inspectOriginality(exam, sourceText);
        let repairAttempts = 0;
        const encounteredValidationIssues: ExamIssue[] = [];
        const encounteredOriginalityWarnings: ExamIssue[] = [];

        const initialIssues = [...validation.structuredIssues, ...originalityWarnings];
        encounteredValidationIssues.push(...validation.structuredIssues);
        encounteredOriginalityWarnings.push(...originalityWarnings);
        if (initialIssues.length > 0) {
            exam = await repairExam(model, exam, initialIssues);
            repairAttempts += 1;
            validation = validateExam(exam, blueprint);
            originalityWarnings = inspectOriginality(exam, sourceText);
            encounteredValidationIssues.push(...validation.structuredIssues);
            encounteredOriginalityWarnings.push(...originalityWarnings);
        }

        let verification = await verify(model, exam);
        const disputes = verification.filter((item) => item.status !== "verified");
        if (disputes.length > 0) {
            exam = await repairExam(model, exam, [], disputes);
            repairAttempts += 1;
            validation = validateExam(exam, blueprint);
            originalityWarnings = inspectOriginality(exam, sourceText);
            encounteredValidationIssues.push(...validation.structuredIssues);
            encounteredOriginalityWarnings.push(...originalityWarnings);
            verification = await verify(model, exam);
        }

        const finalErrors = [...validation.structuredIssues, ...originalityWarnings];
        const remainingDisputes = verification.filter((item) => item.status !== "verified");
        if (finalErrors.length > 0 || remainingDisputes.length > 0) {
            throw new Error(`Exam compiler rejected the draft: ${[
                ...finalErrors.map((entry) => entry.message),
                ...remainingDisputes.flatMap((entry) => entry.issues.map((item) => `Question ${entry.questionNumber}: ${item.description}`)),
            ].join("; ")}`);
        }

        return {
            exam,
            validation,
            trace: {
                pipelineVersion: 2,
                repaired: repairAttempts > 0,
                repairAttempts,
                validationIssues: encounteredValidationIssues,
                verification,
                originalityWarnings: encounteredOriginalityWarnings,
                modelCalls,
                modelIds: [...modelIds],
            },
        };
    };

    try {
        const result = await runPipeline(PRIMARY_MODEL);
        return { ...result, blueprint };
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        try {
            console.log("Trying backup model...");
            const result = await runPipeline(BACKUP_MODEL);
            return { ...result, blueprint };
        } catch (backupError) {
            const backupMsg = backupError instanceof Error ? backupError.message : String(backupError);
            console.error("Backup model also failed:", backupMsg);
            throw new Error(`Generation failed: ${errorMsg}`);
        }
    }
}
