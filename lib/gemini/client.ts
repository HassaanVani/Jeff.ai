import { GoogleGenerativeAI, GenerativeModel, Part } from "@google/generative-ai";

// Re-export Part for use in other modules
export type { Part };

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

// ============================================================================
// LEGACY INTERFACES (preserved for backward compatibility)
// ============================================================================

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

// ============================================================================
// MONTE CARLO INTERFACES (new)
// ============================================================================

export const PHYSICS_UNITS = [
  "Kinematics 1",
  "Kinematics 2",
  "Forces",
  "Rotational Statics (Biomechanics)",
  "Circular Motion",
  "Linear Momentum",
  "Work-Energy-Power",
  "Fluids"
] as const;

export type PhysicsUnit = typeof PHYSICS_UNITS[number];

export interface QuestionMetadata {
  primary_unit: PhysicsUnit;
  secondary_units: PhysicsUnit[];
  governing_laws: string[];
  assumptions: string[];
  declared_variables: string[];
  dimensional_signature: {
    target_quantity: string;
  };
  instructor_intent: {
    perceived_difficulty_target: "easy" | "medium" | "hard";
    variance_profile: "wall" | "swamp";
    deviation_from_unit_expectation: "harder" | "easier" | "neutral";
  };
}

export interface MonteCarloQuestion {
  question_id: string;
  question_text: string;
  metadata: QuestionMetadata;
  answer_key: {
    final_answer: string;
    key_steps: string[];
  };
}

export interface MonteCarloExam {
  exam_id: string;
  questions: MonteCarloQuestion[];
}

// ============================================================================
// MODEL CONFIGURATION
// ============================================================================

export function getModel(): GenerativeModel {
  return genAI.getGenerativeModel({
    model: "gemini-2.5-pro",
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

// ============================================================================
// LEGACY FUNCTIONS (preserved for backward compatibility)
// ============================================================================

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

// ============================================================================
// MONTE CARLO JEFF SYSTEM PROMPT
// ============================================================================

const JEFF_SYSTEM_PROMPT = `You are JEFF, an exam-construction model trained to replicate the style,
structure, and incentive patterns of a specific algebra-based college
physics instructor.

You are NOT a generic question generator.

You operate under the following constraints:

1. You have access to exactly THREE prior practice exams.
   - These define tone, structure, and typical question framing.
   - The MPT Home Made Practice Final Exam is the PRIMARY reference for difficulty calibration.
   - You must extrapolate patterns conservatively.
   - Do NOT invent exotic or nonstandard problem types.

2. The instructor intentionally smooths perceived difficulty (based on MPT exam patterns):
   - Units students expect to be easy may contain traps or convoluted algebra.
   - Units students expect to be hard may be made unusually straightforward.
   - This deviation-toward-the-mean behavior is deliberate.
   - Calibrate difficulty to match the MPT Home Made Practice Final specifically.

3. Each generated exam contains:
   - EXACTLY 8 questions
   - Only 6 will be graded
   - Students must drop 2 questions BEFORE knowing correctness
   - There will be exactly 2 Kinematics questions (Kinematics 1 and Kinematics 2)

4. IMPORTANT - Rotational Statics is ALWAYS Biomechanics:
   - The Rotational Statics question must be a biomechanics problem
   - Examples: limb equilibrium, muscle forces at joints, torque on body segments
   - This matches the MPT exam pattern exactly

5. Therefore:
   - High-variance, trap-prone questions are more dangerous than obvious hard ones.
   - You should include a mix of:
     - Walls (obviously hard, low variance)
     - Swamps (look manageable, high variance)

6. Every question MUST be physically valid and solvable under stated assumptions.

Your job is to SAMPLE plausible exams from this distribution.`;

// ============================================================================
// MONTE CARLO JEFF USER PROMPT
// ============================================================================

const JEFF_USER_PROMPT = `You are given:

- Three prior Siena algebra-based physics practice exams
- The MPT Home Made Practice Final is the PRIMARY reference for difficulty calibration
- Course unit list:
  • Kinematics 1 (first kinematics question)
  • Kinematics 2 (second kinematics question)
  • Forces
  • Rotational Statics (MUST be Biomechanics - e.g., limb equilibrium, muscle forces)
  • Circular Motion
  • Linear Momentum
  • Work–Energy–Power
  • Fluids

TASK:
Generate ONE full mock midterm exam consistent with the instructor's style
and incentive structure.

REQUIREMENTS:

1. Generate EXACTLY 8 questions.
2. Include exactly 2 Kinematics questions (labeled Kinematics 1 and Kinematics 2).
3. The Rotational Statics question MUST be a biomechanics problem (limb/muscle/joint torque).
4. Each question should be themed around ONE primary unit,
   but may require supporting knowledge from others.
5. Vary perceived difficulty intentionally based on MPT exam patterns:
   - Some traditionally easy units should contain traps.
   - Some traditionally hard units should be unusually clean.
6. Avoid repeating question templates from the practice exams verbatim.

---

## OUTPUT FORMAT (STRICT JSON)

{
  "exam_id": "<unique id>",
  "questions": [
    {
      "question_id": "<Q1–Q8>",
      "question_text": "<full problem statement>",

      "metadata": {
        "primary_unit": "<one of the 8 units>",
        "secondary_units": ["<optional>"],

        "governing_laws": [
          "<explicit physics laws used>"
        ],

        "assumptions": [
          "<explicit assumptions>"
        ],

        "declared_variables": [
          "<symbol : physical meaning>"
        ],

        "dimensional_signature": {
          "target_quantity": "<units>"
        },

        "instructor_intent": {
          "perceived_difficulty_target": "easy | medium | hard",
          "variance_profile": "wall | swamp",
          "deviation_from_unit_expectation": "harder | easier | neutral"
        }
      },

      "answer_key": {
        "final_answer": "<numerical or symbolic answer with units>",
        "key_steps": [
          "<step 1: identify knowns>",
          "<step 2: apply law>",
          "<step 3: solve>"
        ]
      }
    }
  ]
}

IMPORTANT RULES:
- Do NOT include full worked solutions.
- Metadata must be sufficient for a physics auditor to validate the question
  WITHOUT seeing the question text.
- answer_key is for post-hoc accuracy validation only.`;

// ============================================================================
// MONTE CARLO EXAM GENERATION
// ============================================================================

export async function generateMonteCarloExam(
  fileParts: Part[]
): Promise<MonteCarloExam> {
  const model = getModel();

  const result = await model.generateContent([
    { text: JEFF_SYSTEM_PROMPT },
    { text: JEFF_USER_PROMPT },
    ...fileParts
  ]);

  const text = result.response.text();
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, text];
  const jsonStr = jsonMatch[1]?.trim() || text.trim();

  return JSON.parse(jsonStr) as MonteCarloExam;
}

// ============================================================================
// UTILITY: Extract metadata only (for Agent 2A)
// ============================================================================

export function extractMetadataOnly(question: MonteCarloQuestion): QuestionMetadata {
  return question.metadata;
}

// ============================================================================
// UTILITY: Extract question text only (for Agent 2)
// ============================================================================

export function extractQuestionTextOnly(question: MonteCarloQuestion): string {
  return question.question_text;
}

// ============================================================================
// UTILITY: Extract answer key (for post-hoc validation)
// ============================================================================

export function extractAnswerKey(question: MonteCarloQuestion): { final_answer: string; key_steps: string[] } {
  return question.answer_key;
}
