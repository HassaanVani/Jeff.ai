import { GoogleGenerativeAI, Part } from "@google/generative-ai";
import { extractTextFromPDF } from "../pdf";
import { buildAnalysisPrompt, buildGenerationPrompt, ANALYSIS_SCHEMA, EXAM_SCHEMA } from "./prompts";
import { validateAnalysis, validateExam } from "./validation";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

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
    solution: string;
    rationalization: string;
    relatedTopics: string[];
}

// ---------------------------------------------------------------------------
//  Model configuration
// ---------------------------------------------------------------------------

const PRIMARY_MODEL = "gemini-3-flash-preview";
const BACKUP_MODEL = "gemini-2.5-pro";

interface ModelOptions {
    temperature: number;
    responseSchema?: object;
}

function getModel(useBackup: boolean, opts: ModelOptions) {
    return genAI.getGenerativeModel({
        model: useBackup ? BACKUP_MODEL : PRIMARY_MODEL,
        generationConfig: {
            temperature: opts.temperature,
            topP: 0.95,
            responseMimeType: "application/json",
            responseSchema: opts.responseSchema as Parameters<typeof genAI.getGenerativeModel>[0]["generationConfig"] extends { responseSchema?: infer S } ? S : never,
        },
    });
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
    textContent?: string
): Promise<AnalysisResult> {
    const prompt = buildAnalysisPrompt(textContent);
    const modelOpts: ModelOptions = { temperature: 0.3, responseSchema: ANALYSIS_SCHEMA };

    try {
        const model = getModel(false, modelOpts);
        const result = await withRetry(() => model.generateContent([prompt, ...fileParts]));
        const analysis = JSON.parse(result.response.text()) as AnalysisResult;

        validateAnalysis(analysis);
        return analysis;
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        try {
            const backupModel = getModel(true, modelOpts);
            console.log("Trying backup model...");
            const result = await withRetry(() => backupModel.generateContent([prompt, ...fileParts]));
            const analysis = JSON.parse(result.response.text()) as AnalysisResult;

            validateAnalysis(analysis);
            return analysis;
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
    }
): Promise<{ exam: GeneratedExam; validation: ReturnType<typeof validateExam> }> {
    // Detected count drives the prompt (what to ask the model for)
    const promptQuestionCount = analysis.detectedQuestionCount || options?.numQuestions || 10;
    // User's requested count is what we validate against
    const userRequestedCount = options?.numQuestions || promptQuestionCount;
    const prompt = buildGenerationPrompt(analysis, options);
    const modelOpts: ModelOptions = { temperature: 0.7, responseSchema: EXAM_SCHEMA };

    try {
        const model = getModel(false, modelOpts);
        const result = await withRetry(() => model.generateContent([prompt, ...fileParts]));
        const exam = JSON.parse(result.response.text()) as GeneratedExam;

        const validation = validateExam(exam, userRequestedCount);
        if (!validation.valid) {
            console.warn("Exam validation issues (non-fatal):", validation.issues);
        }
        return { exam, validation };
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        try {
            const backupModel = getModel(true, modelOpts);
            console.log("Trying backup model...");
            const result = await withRetry(() => backupModel.generateContent([prompt, ...fileParts]));
            const exam = JSON.parse(result.response.text()) as GeneratedExam;

            const validation = validateExam(exam, userRequestedCount);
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

