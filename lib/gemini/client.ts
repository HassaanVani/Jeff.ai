import { GoogleGenerativeAI, GenerativeModel, Part } from "@google/generative-ai";

// Initialize Gemini client
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export interface GeminiResponse {
    text: string;
    error?: string;
}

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

/**
 * Get the Gemini 2.5 Pro model for high-reasoning tasks
 */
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

/**
 * Convert file to base64 for Gemini multimodal input
 */
export function fileToGenerativePart(base64Data: string, mimeType: string): Part {
    return {
        inlineData: {
            data: base64Data,
            mimeType,
        },
    };
}

/**
 * Process multiple files into Gemini-compatible parts
 */
export function processFiles(files: { base64: string; mimeType: string }[]): Part[] {
    return files.map(file => fileToGenerativePart(file.base64, file.mimeType));
}

/**
 * Analyze uploaded materials to extract pedagogical patterns
 */
export async function analyzeDocuments(
    fileParts: Part[],
    textContent?: string
): Promise<AnalysisResult> {
    const model = getModel();

    const analysisPrompt = `You are J.E.F.F. (Joint Exam Forecasting Framework), a world-class educational analyst.

Analyze the following course materials (notes, past exams, study guides) and extract:

1. **Topic Distribution**: Identify all topics covered and estimate what percentage of questions focus on each topic.

2. **Style Patterns**: Detect the instructor's question style:
   - Question types (multiple choice, short answer, free response, calculations)
   - Are questions wordy or concise?
   - Is the math calculus-heavy or algebra-focused?
   - Any specific significant figure requirements?
   - Common "traps" or trick questions
   - Average question length

3. **Instructor Tendencies**: What patterns suggest what the instructor values?

4. **Difficulty Level**: Overall difficulty (introductory, intermediate, advanced)

5. **Recommendations**: What should students focus on most?

${textContent ? `Additional context: ${textContent}` : ""}

Respond ONLY with valid JSON matching this structure:
{
  "topics": [
    { "topic": "Topic Name", "percentage": 30, "subtopics": ["subtopic1", "subtopic2"] }
  ],
  "stylePatterns": {
    "questionTypes": [{ "type": "multiple-choice", "frequency": 40 }],
    "isWordyQuestions": true,
    "isCalculusHeavy": false,
    "significantFigures": 3,
    "hasMultipleChoice": true,
    "hasFreeResponse": true,
    "averageQuestionLength": "medium",
    "commonTraps": ["Unit conversion errors", "Sign mistakes"]
  },
  "instructorTendencies": ["Values conceptual understanding", "Tests edge cases"],
  "difficultyLevel": "intermediate",
  "recommendations": ["Focus on problem-solving strategies", "Review unit conversions"]
}`;

    try {
        const result = await model.generateContent([analysisPrompt, ...fileParts]);
        const response = result.response;
        const text = response.text();

        // Extract JSON from response (handles markdown code blocks)
        const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, text];
        const jsonStr = jsonMatch[1]?.trim() || text.trim();

        return JSON.parse(jsonStr) as AnalysisResult;
    } catch (error) {
        console.error("Analysis error:", error);
        throw new Error(`Failed to analyze documents: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
}

/**
 * Generate a synthetic exam based on analysis
 */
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

    const generationPrompt = `You are J.E.F.F. (Joint Exam Forecasting Framework). Based on the analysis of course materials, generate a NEW practice exam.

**CRITICAL: FORMAT MATCHING**
Look at the uploaded materials carefully. If ANY practice tests, past exams, or quizzes are included:
- You MUST replicate their EXACT formatting structure
- Match the header style, question numbering format, point notation
- Copy the exact spacing and layout conventions
- If they use "Question 1.", you use "Question 1." 
- If they use "1)" you use "1)"
- If points are shown as "[10 pts]" vs "(10 points)" - match it exactly
- Match multiple choice format (A. vs a) vs A) etc.)

**Analysis Results:**
${JSON.stringify(analysis, null, 2)}

**Requirements:**
1. Generate exactly ${numQuestions} questions
2. Match the topic distribution from the analysis
3. Replicate the instructor's question style EXACTLY - if you see a past exam, yours must look identical
4. Include the same types of "traps" identified
5. Match the difficulty level: ${analysis.difficultyLevel}
6. MOST IMPORTANT: The generated exam should be INDISTINGUISHABLE in format from any practice tests in the inputs

**For EACH question, you MUST provide:**
- A "rationalization" explaining WHY this topic/format was predicted based on the source materials
- A complete step-by-step solution using methods from the student's notes

**Output Format (JSON only):**
{
  "title": "${examTitle}",
  "instructions": "General instructions for the exam...",
  "totalPoints": 100,
  "timeLimit": "${timeLimit}",
  "formatNotes": "Description of the format style being matched (e.g., 'Matching Dr. Smith Chemistry 101 Exam 2 format')",
  "questions": [
    {
      "number": 1,
      "points": 10,
      "type": "multiple-choice",
      "question": "The full question text...",
      "options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],
      "solution": "Step-by-step solution...",
      "rationalization": "This topic appeared in 3 of 5 past exams...",
      "relatedTopics": ["Topic 1", "Topic 2"]
    }
  ]
}

Generate an ISOMORPHIC exam - it should feel like the SAME test style but with different numbers and scenarios.`;

    try {
        const result = await model.generateContent([generationPrompt, ...fileParts]);
        const response = result.response;
        const text = response.text();

        // Extract JSON from response
        const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, text];
        const jsonStr = jsonMatch[1]?.trim() || text.trim();

        return JSON.parse(jsonStr) as GeneratedExam;
    } catch (error) {
        console.error("Generation error:", error);
        throw new Error(`Failed to generate exam: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
}
