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
 * - PDFs: extract text server-side, send as text Part (falls back to inlineData if extraction fails)
 * - Images: send as inlineData Part (Gemini handles image interpretation natively)
 *
 * Returns { parts, extractedText } — extractedText is the concatenated PDF text
 * which can be injected into prompts for additional context.
 */
export async function processFiles(
    files: { base64: string; mimeType: string; name?: string }[]
): Promise<{ parts: Part[]; extractedText: string }> {
    const parts: Part[] = [];
    const textChunks: string[] = [];

    for (const file of files) {
        if (file.mimeType === "application/pdf") {
            const text = await extractTextFromPDF(file.base64);
            if (text.length > 0) {
                // Successfully extracted text — send as text Part
                const label = file.name ? `[${file.name}]:\n` : "";
                parts.push({ text: `${label}${text}` });
                textChunks.push(text);
            } else {
                // Extraction failed (scanned PDF) — fall back to multimodal
                parts.push(fileToGenerativePart(file.base64, file.mimeType));
            }
        } else {
            // Images go through as inlineData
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
        const result = await model.generateContent([prompt, ...fileParts]);
        const analysis = JSON.parse(result.response.text()) as AnalysisResult;

        validateAnalysis(analysis);
        return analysis;
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        try {
            const backupModel = getModel(true, modelOpts);
            console.log("Trying backup model...");
            const result = await backupModel.generateContent([prompt, ...fileParts]);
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
    const numQuestions = analysis.detectedQuestionCount || options?.numQuestions || 10;
    const prompt = buildGenerationPrompt(analysis, options);
    const modelOpts: ModelOptions = { temperature: 0.7, responseSchema: EXAM_SCHEMA };

    try {
        const model = getModel(false, modelOpts);
        const result = await model.generateContent([prompt, ...fileParts]);
        const exam = JSON.parse(result.response.text()) as GeneratedExam;

        const validation = validateExam(exam, numQuestions);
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
            const result = await backupModel.generateContent([prompt, ...fileParts]);
            const exam = JSON.parse(result.response.text()) as GeneratedExam;

            const validation = validateExam(exam, numQuestions);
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
