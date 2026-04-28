import { GoogleGenerativeAI, GenerativeModel, Part } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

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

// Primary and backup models
const PRIMARY_MODEL = "gemini-3-flash-preview";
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

// Count open braces/brackets with proper escape handling
function countBrackets(str: string): { braces: number; brackets: number; inString: boolean } {
    let braces = 0, brackets = 0, inString = false;
    for (let i = 0; i < str.length; i++) {
        const char = str[i];
        if (inString) {
            if (char === '\\') { i++; continue; }
            if (char === '"') inString = false;
            continue;
        }
        if (char === '"') { inString = true; continue; }
        if (char === '{') braces++;
        else if (char === '}') braces--;
        else if (char === '[') brackets++;
        else if (char === ']') brackets--;
    }
    return { braces, brackets, inString };
}

// Close any open strings, brackets, and braces; remove trailing commas
function closeBrackets(str: string): string {
    const { braces, brackets, inString } = countBrackets(str);
    let fixed = str;
    if (inString) fixed += '"';
    for (let i = 0; i < brackets; i++) fixed += ']';
    for (let i = 0; i < braces; i++) fixed += '}';
    // Remove trailing commas before closers
    fixed = fixed.replace(/,(\s*[\]}])/g, '$1');
    return fixed;
}

// Robust JSON extraction - handles truncated/malformed responses
function extractAndFixJSON(text: string): string {
    // Remove markdown code blocks
    let jsonStr = text;
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
        jsonStr = codeBlockMatch[1].trim();
    } else {
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start !== -1 && end > start) {
            jsonStr = text.slice(start, end + 1);
        }
    }

    // Try parsing as-is
    try {
        JSON.parse(jsonStr);
        return jsonStr;
    } catch {
        // Fall through to fix
    }

    // First pass: close open brackets/braces
    let fixed = closeBrackets(jsonStr);
    try {
        JSON.parse(fixed);
        return fixed;
    } catch {
        // Fall through
    }

    // Second pass: strip the last incomplete property/element, then re-close
    // This handles truncated values like: "key": tru  or  "key": "partial
    fixed = jsonStr
        .replace(/,\s*"[^"]*"?\s*:?\s*[^,\[\]{}"]*$/, '')  // incomplete object property
        .replace(/,\s*[^,\[\]{}"]*$/, '');                    // incomplete array element
    fixed = closeBrackets(fixed);
    try {
        JSON.parse(fixed);
        return fixed;
    } catch {
        // Fall through
    }

    // Third pass: walk backwards to find last valid JSON boundary
    for (let end = jsonStr.length; end > 0; end--) {
        const char = jsonStr[end - 1];
        if (char !== '"' && char !== '}' && char !== ']' && !/\d/.test(char)
            && char !== 'e' && char !== 'l' && char !== 'u') continue;
        const attempt = closeBrackets(jsonStr.slice(0, end));
        try {
            JSON.parse(attempt);
            return attempt;
        } catch {
            continue;
        }
    }

    // Return best effort
    return closeBrackets(jsonStr);
}



export async function analyzeDocuments(
    fileParts: Part[],
    textContent?: string
): Promise<AnalysisResult> {
    const analysisPrompt = `You are J.E.F.F. (Joint Exam Forecasting Framework), an educational analyst.

Analyze the uploaded practice tests and course materials. Base ALL observations on what you ACTUALLY see in the documents.

Extract the following:

1. **topics**: What topics are covered? Estimate percentage weight for each based on question frequency.

2. **styleObservations**: List specific observations about the exam style. Examples:
   - "Questions use real-world scenarios involving cars, projectiles, etc."
   - "Most problems require multi-step calculations"
   - "Significant figures are important (3 sig figs expected)"
   - "Questions often include diagrams or figures"
   - "Heavy emphasis on conceptual understanding"

3. **questionStyle**: Analyze the question format:
   - questionTypes: What types appear and how often?
   - prefersSituational: Do questions use story/scenario setups (true) or are they direct/abstract (false)?
   - formatNotes: How are questions formatted? (numbering style, point notation, etc.)
   - commonPatterns: Recurring question structures or setups you notice

4. **instructorTendencies**: What does the instructor seem to value?

5. **difficultyLevel**: Your assessment of the difficulty

6. **recommendations**: What should students focus on?

7. **detectedQuestionCount**: Count questions on a SINGLE typical test (average if multiple tests)

${textContent ? `Context: ${textContent}` : ""}

Respond with ONLY valid JSON:
{
  "topics": [{ "topic": "Kinematics", "percentage": 25, "subtopics": ["projectile motion", "free fall"] }],
  "styleObservations": [
    "Questions frequently use real-world scenarios (cars, balls, ramps)",
    "Multi-part questions are common (a, b, c, d parts)",
    "Requires showing work and using proper units"
  ],
  "questionStyle": {
    "questionTypes": [{ "type": "free-response", "frequency": 60 }, { "type": "multiple-choice", "frequency": 40 }],
    "prefersSituational": true,
    "formatNotes": ["Questions numbered 1-10", "Points shown in parentheses", "Sub-parts labeled a) b) c)"],
    "commonPatterns": ["Given a scenario, find multiple quantities", "Compare two situations"]
  },
  "instructorTendencies": ["Values problem-solving process over final answer", "Tests edge cases"],
  "difficultyLevel": "intermediate - requires solid algebra and conceptual understanding",
  "recommendations": ["Practice multi-step problems", "Review unit conversions"],
  "detectedQuestionCount": 10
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

**CRITICAL - MATCH THE ORIGINAL DIFFICULTY AND LENGTH:**
- Your questions MUST be the SAME difficulty level as the practice tests provided
- Your questions MUST be the SAME LENGTH and COMPLEXITY as the originals
- If the original questions have multiple parts (a, b, c, d), yours should too
- If the original questions require multi-step calculations, yours should too
- If the original questions are long and detailed, yours must be equally long and detailed
- DO NOT simplify or shorten questions - match the originals exactly

**Difficulty Level from Analysis:** ${analysis.difficultyLevel}

**Style Guidelines from Analysis:**
${analysis.styleObservations?.join('\n') || 'Match the style of the input materials'}

**Question Style:**
${analysis.questionStyle?.prefersSituational ?
            '- Use situational/story-based questions with realistic scenarios\n- Include specific numerical values and real-world context' :
            '- Match the question style from the practice tests'}
${analysis.questionStyle?.commonPatterns?.map(p => `- ${p}`).join('\n') || ''}

**Format Requirements:**
${analysis.questionStyle?.formatNotes?.map(f => `- ${f}`).join('\n') || '- Match the format of the input practice tests'}

**Topics to Cover (match these percentages):**
${analysis.topics.map(t => `- ${t.topic} (${t.percentage}%)`).join('\n')}

Analysis: ${JSON.stringify(analysis)}

Return ONLY valid JSON:
{
  "title": "${examTitle}",
  "instructions": "Instructions matching the original test style",
  "totalPoints": 100,
  "timeLimit": "${timeLimit}",
  "questions": [
    {
      "number": 1,
      "points": 10,
      "type": "free-response",
      "question": "A detailed, multi-part question matching the difficulty of the originals...",
      "options": null,
      "solution": "Complete step-by-step solution with all work shown",
      "rationalization": "This topic appeared in source materials",
      "relatedTopics": ["Topic1", "Topic2"]
    }
  ]
}

Generate EXACTLY ${numQuestions} questions. Output ONLY the JSON.`;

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
