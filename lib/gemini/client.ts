import { GoogleGenerativeAI, GenerativeModel, Part } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export interface AnalysisResult {
    topics: TopicDistribution[];
    stylePatterns: StylePattern;
    instructorTendencies: string[];
    difficultyLevel: "introductory" | "intermediate" | "advanced";
    recommendations: string[];
}

export interface TopicDistribution {
    topic: string;
    percentage: number;
    subtopics: string[];
}

export interface StylePattern {
    questionTypes: { type: string; frequency: number }[];
    isWordyQuestions: boolean;
    isCalculusHeavy: boolean;
    significantFigures: number | null;
    hasMultipleChoice: boolean;
    hasFreeResponse: boolean;
    averageQuestionLength: "short" | "medium" | "long";
    commonTraps: string[];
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

export function getModel(): GenerativeModel {
    return genAI.getGenerativeModel({
        model: "gemini-2.5-flash",
        generationConfig: {
            temperature: 0.7,
            topP: 0.95,
            maxOutputTokens: 65536,
        },
    });
}

export function fileToGenerativePart(base64Data: string, mimeType: string): Part {
    return {
        inlineData: {
            data: base64Data,
            mimeType,
        },
    };
}

export function processFiles(files: { base64: string; mimeType: string }[]): Part[] {
    return files.map(file => fileToGenerativePart(file.base64, file.mimeType));
}

export async function analyzeDocuments(
    fileParts: Part[],
    textContent?: string
): Promise<AnalysisResult> {
    const model = getModel();

    const analysisPrompt = `You are J.E.F.F. (Joint Exam Forecasting Framework), an educational analyst.

Analyze the following course materials and extract:

1. Topic Distribution: Topics covered and percentage estimates
2. Style Patterns: Question types, wordiness, math level, traps
3. Instructor Tendencies: What the instructor values
4. Difficulty Level: introductory/intermediate/advanced
5. Recommendations: What to focus on

${textContent ? `Context: ${textContent}` : ""}

Respond ONLY with valid JSON:
{
  "topics": [{ "topic": "Name", "percentage": 30, "subtopics": ["sub1"] }],
  "stylePatterns": {
    "questionTypes": [{ "type": "multiple-choice", "frequency": 40 }],
    "isWordyQuestions": true,
    "isCalculusHeavy": false,
    "significantFigures": 3,
    "hasMultipleChoice": true,
    "hasFreeResponse": true,
    "averageQuestionLength": "medium",
    "commonTraps": ["Unit errors"]
  },
  "instructorTendencies": ["Values concepts"],
  "difficultyLevel": "intermediate",
  "recommendations": ["Focus on X"]
}`;

    const result = await model.generateContent([analysisPrompt, ...fileParts]);
    const text = result.response.text();
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, text];
    const jsonStr = jsonMatch[1]?.trim() || text.trim();
    return JSON.parse(jsonStr) as AnalysisResult;
}

export async function generateExam(
    fileParts: Part[],
    analysis: AnalysisResult,
    options?: {
        numQuestions?: number;
        examTitle?: string;
        timeLimit?: string;
    }
): Promise<GeneratedExam> {
    const model = getModel();
    const numQuestions = options?.numQuestions || 10;
    const examTitle = options?.examTitle || "Practice Exam";
    const timeLimit = options?.timeLimit || "60 minutes";

    const prompt = `Generate a ${numQuestions}-question practice exam.

CRITICAL: If any practice tests are in the materials, match their EXACT format (numbering, point notation, MCQ style).

Analysis: ${JSON.stringify(analysis)}

Respond ONLY with valid JSON:
{
  "title": "${examTitle}",
  "instructions": "Instructions here",
  "totalPoints": 100,
  "timeLimit": "${timeLimit}",
  "questions": [
    {
      "number": 1,
      "points": 10,
      "type": "multiple-choice",
      "question": "Question text",
      "options": ["A) Opt1", "B) Opt2", "C) Opt3", "D) Opt4"],
      "solution": "A) because...",
      "rationalization": "Topic appeared often",
      "relatedTopics": ["Topic1"]
    }
  ]
}`;

    const result = await model.generateContent([prompt, ...fileParts]);
    const text = result.response.text();
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, text];
    const jsonStr = jsonMatch[1]?.trim() || text.trim();
    return JSON.parse(jsonStr) as GeneratedExam;
}
