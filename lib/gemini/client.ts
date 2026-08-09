import { GoogleGenAI, ThinkingLevel, type Part, type Schema } from "@google/genai";
import { extractTextFromPDF } from "../pdf";
import { buildAnalysisPrompt, buildGenerationPrompt, ANALYSIS_SCHEMA, EXAM_SCHEMA } from "./prompts";
import { validateAnalysis, validateExam } from "./validation";
import { clampQuestionCount, type ExamGuidance } from "../exam-guidance";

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
    validateAnalysis(analysis);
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
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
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
    files: { base64: string; mimeType: string; name?: string }[],
    textOnlyMode: boolean = false
): Promise<{ parts: Part[]; extractedText: string }> {
    const parts: Part[] = [];
    const textChunks: string[] = [];

    for (const file of files) {
        if (file.mimeType === "application/pdf") {
            const text = await extractTextFromPDF(file.base64);
            const hasText = text.length > 0;

            if (hasText) {
                textChunks.push(text);
                if (textOnlyMode) {
                    // Fast mode: only send the extracted text, drop visual context
                    const label = file.name ? `[${file.name}]:\n` : "";
                    parts.push({ text: `${label}${text}` });
                    continue;
                }
            }

            // Standard mode or fallback: send the original file as inlineData
            // preserves diagrams, images, formatting, and visual layout.
            parts.push(fileToGenerativePart(file.base64, file.mimeType));
        } else {
            // Images always go through as inlineData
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
    },
    guidance?: ExamGuidance,
    onModelExecution?: (metadata: ModelExecutionMetadata) => void
): Promise<{ exam: GeneratedExam; validation: ReturnType<typeof validateExam> }> {
    const requestedCount = clampQuestionCount(
        guidance?.exactQuestionCount ?? options?.numQuestions ?? analysis.detectedQuestionCount ?? 10
    );
    const prompt = buildGenerationPrompt(analysis, options, guidance);
    const modelOpts: ModelOptions = { responseSchema: EXAM_SCHEMA };

    try {
        const result = await withRetry(() => generateStructured(PRIMARY_MODEL, prompt, fileParts, modelOpts));
        onModelExecution?.(result.execution);
        const exam = JSON.parse(result.text) as GeneratedExam;

        const validation = validateExam(exam, requestedCount);
        if (!validation.valid) {
            console.warn("Exam validation issues (non-fatal):", validation.issues);
        }
        return { exam, validation };
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        try {
            console.log("Trying backup model...");
            const result = await withRetry(() => generateStructured(BACKUP_MODEL, prompt, fileParts, modelOpts));
            onModelExecution?.(result.execution);
            const exam = JSON.parse(result.text) as GeneratedExam;

            const validation = validateExam(exam, requestedCount);
            if (!validation.valid) {
                console.warn("Exam validation issues (non-fatal, backup):", validation.issues);
            }
            return { exam, validation };
        } catch (backupError) {
            const backupMsg = backupError instanceof Error ? backupError.message : String(backupError);
            console.error("Backup model also failed:", backupMsg);
            throw new Error(`Generation failed: ${errorMsg}`);
        }
    }
}
