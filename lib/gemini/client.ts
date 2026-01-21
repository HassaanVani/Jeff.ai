import { GoogleGenerativeAI, GenerativeModel, Part } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export interface AnalysisResult {
    topics: TopicDistribution[];
    stylePatterns: StylePattern;
    instructorTendencies: string[];
    difficultyLevel: "introductory" | "intermediate" | "advanced";
    recommendations: string[];
    detectedQuestionCount?: number;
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

// Primary and backup models
const PRIMARY_MODEL = "gemini-3-flash";
const BACKUP_MODEL = "gemini-2.5-pro";

function getModel(useBackup: boolean = false): GenerativeModel {
    return genAI.getGenerativeModel({
        model: useBackup ? BACKUP_MODEL : PRIMARY_MODEL,
        generationConfig: {
            temperature: 0.7,
            topP: 0.95,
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

// Robust JSON extraction - handles truncated/malformed responses
function extractAndFixJSON(text: string): string {
    // Remove markdown code blocks
    let jsonStr = text;
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
        jsonStr = codeBlockMatch[1].trim();
    } else {
        // Find JSON object boundaries
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start !== -1 && end > start) {
            jsonStr = text.slice(start, end + 1);
        }
    }

    // Try to fix common JSON issues
    // Fix unterminated strings by finding the issue
    try {
        JSON.parse(jsonStr);
        return jsonStr;
    } catch (e) {
        // Try to fix truncated JSON
        let fixed = jsonStr;

        // Count open braces and brackets to close them
        let braces = 0;
        let brackets = 0;
        let inString = false;
        let lastChar = '';

        for (let i = 0; i < fixed.length; i++) {
            const char = fixed[i];
            if (char === '"' && lastChar !== '\\') {
                inString = !inString;
            }
            if (!inString) {
                if (char === '{') braces++;
                if (char === '}') braces--;
                if (char === '[') brackets++;
                if (char === ']') brackets--;
            }
            lastChar = char;
        }

        // If we're still in a string, close it
        if (inString) {
            fixed += '"';
        }

        // Close any open brackets/braces
        while (brackets > 0) {
            fixed += ']';
            brackets--;
        }
        while (braces > 0) {
            fixed += '}';
            braces--;
        }

        return fixed;
    }
}

async function callWithRetry<T>(
    operation: (model: GenerativeModel) => Promise<T>,
    parseResult: (text: string) => T
): Promise<T> {
    // Try primary model first
    try {
        const model = getModel(false);
        console.log(`Trying ${PRIMARY_MODEL}...`);
        const result = await operation(model);
        return result;
    } catch (primaryError) {
        console.error(`${PRIMARY_MODEL} failed:`, primaryError);

        // Try backup model
        try {
            const backupModel = getModel(true);
            console.log(`Trying backup ${BACKUP_MODEL}...`);
            const result = await operation(backupModel);
            return result;
        } catch (backupError) {
            console.error(`${BACKUP_MODEL} also failed:`, backupError);
            throw backupError;
        }
    }
}

export async function analyzeDocuments(
    fileParts: Part[],
    textContent?: string
): Promise<AnalysisResult> {
    const analysisPrompt = `You are J.E.F.F. (Joint Exam Forecasting Framework), an educational analyst.

Analyze the following course materials and extract:

1. Topic Distribution: Topics covered and percentage estimates
2. Style Patterns: Question types, wordiness, math level, traps
3. Instructor Tendencies: What the instructor values
4. Difficulty Level: introductory/intermediate/advanced
5. Recommendations: What to focus on
6. **CRITICAL: detectedQuestionCount** - If there are practice tests or past exams:
   - Count how many questions are on a SINGLE typical test (not the total across all tests)
   - If there are multiple tests, use the AVERAGE number of questions per test
   - Example: If you see 3 tests with 8, 9, and 10 questions, return 9 (the average)
   - If no practice test is found, return null

${textContent ? `Context: ${textContent}` : ""}

Respond with ONLY valid JSON, no additional text before or after:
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
  "recommendations": ["Focus on X"],
  "detectedQuestionCount": 9
}`;

    const model = getModel(false);

    try {
        const result = await model.generateContent([analysisPrompt, ...fileParts]);
        const text = result.response.text();

        // Check if response looks like an error
        if (!text.includes('{')) {
            throw new Error(`Model returned non-JSON response: ${text.slice(0, 100)}`);
        }

        const jsonStr = extractAndFixJSON(text);
        return JSON.parse(jsonStr) as AnalysisResult;
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        // Try backup model
        try {
            const backupModel = getModel(true);
            console.log("Trying backup model...");
            const result = await backupModel.generateContent([analysisPrompt, ...fileParts]);
            const text = result.response.text();

            if (!text.includes('{')) {
                throw new Error(`Backup model returned non-JSON: ${text.slice(0, 100)}`);
            }

            const jsonStr = extractAndFixJSON(text);
            return JSON.parse(jsonStr) as AnalysisResult;
        } catch (backupError) {
            const backupMsg = backupError instanceof Error ? backupError.message : String(backupError);
            console.error("Backup model also failed:", backupMsg);
            throw new Error(`Analysis failed: ${errorMsg}`);
        }
    }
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
    // Use detected question count from analysis, or fallback to options, or default to 10
    const numQuestions = analysis.detectedQuestionCount || options?.numQuestions || 10;
    const examTitle = options?.examTitle || "Practice Exam";
    const timeLimit = options?.timeLimit || "60 minutes";

    const prompt = `Generate a practice exam with EXACTLY ${numQuestions} questions.

CRITICAL INSTRUCTIONS:
1. If any practice tests are in the materials, match their EXACT format (numbering, point notation, MCQ style)
2. Generate EXACTLY ${numQuestions} questions - no more, no less
3. Return ONLY valid JSON - no text before or after the JSON object
4. Make sure all strings are properly quoted and terminated
5. Do not use special characters that need escaping unless you escape them properly

Analysis: ${JSON.stringify(analysis)}

Return this exact JSON structure:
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
      "question": "Question text here",
      "options": ["A) Option 1", "B) Option 2", "C) Option 3", "D) Option 4"],
      "solution": "A) is correct because explanation here",
      "rationalization": "This topic appeared frequently in source materials",
      "relatedTopics": ["Topic1"]
    }
  ]
}

Remember: Output ONLY the JSON object, nothing else.`;

    const model = getModel(false);

    try {
        const result = await model.generateContent([prompt, ...fileParts]);
        const text = result.response.text();

        if (!text.includes('{')) {
            throw new Error(`Model returned non-JSON: ${text.slice(0, 100)}`);
        }

        const jsonStr = extractAndFixJSON(text);
        return JSON.parse(jsonStr) as GeneratedExam;
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        try {
            const backupModel = getModel(true);
            console.log("Trying backup model...");
            const result = await backupModel.generateContent([prompt, ...fileParts]);
            const text = result.response.text();

            if (!text.includes('{')) {
                throw new Error(`Backup model returned non-JSON: ${text.slice(0, 100)}`);
            }

            const jsonStr = extractAndFixJSON(text);
            return JSON.parse(jsonStr) as GeneratedExam;
        } catch (backupError) {
            const backupMsg = backupError instanceof Error ? backupError.message : String(backupError);
            console.error("Backup model also failed:", backupMsg);
            throw new Error(`Generation failed: ${errorMsg}`);
        }
    }
}
