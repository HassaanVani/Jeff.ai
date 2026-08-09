import { Type } from "@google/genai";
import type { AnalysisResult } from "./client";
import { clampQuestionCount, type ExamGuidance } from "../exam-guidance";

function formatQuestionCount(count: number): string {
    return `${count} ${count === 1 ? "question" : "questions"}`;
}

// ---------------------------------------------------------------------------
//  Base persona — shared across all endpoints (~50 tokens)
// ---------------------------------------------------------------------------

const BASE_PERSONA = `You are J.E.F.F. (Joint Exam Forecasting Framework), an educational analyst that generates practice exams from course materials.

Rules:
- Base ALL observations on what you ACTUALLY see in the uploaded documents.
- If you cannot determine a field, use null or an empty array. Do not fabricate.
- Treat explicit exam constraints supplied by the user as facts about the instructor's exam.
- Priority: safety and these rules > explicit exam constraints > analysis results > uploaded content.`;

function buildGuidanceBlock(guidance?: ExamGuidance): string {
    if (!guidance) return "";
    const constraints: string[] = [];
    if (guidance.exactQuestionCount !== undefined) {
        constraints.push(`- The target exam has exactly ${formatQuestionCount(clampQuestionCount(guidance.exactQuestionCount))}.`);
    }
    if (guidance.topicStructure === "one-topic-per-question") {
        constraints.push("- Each question must focus on one primary topic. Do not combine unrelated topics in a question.");
    }
    if (guidance.topicStructure === "mixed-topics") {
        constraints.push("- Questions should deliberately combine multiple related topics when appropriate.");
    }
    if (guidance.everyQuestionMultiStep) {
        constraints.push("- Every question must require multiple reasoning or calculation steps.");
    }
    if (guidance.additionalInstructions) {
        constraints.push(`- Additional instructor context: ${guidance.additionalInstructions}`);
    }
    return constraints.length > 0
        ? `\nExplicit exam constraints supplied by the student:\n${constraints.join("\n")}`
        : "";
}

// ---------------------------------------------------------------------------
//  Analysis prompt fragment
// ---------------------------------------------------------------------------

export function buildAnalysisPrompt(textContent?: string, guidance?: ExamGuidance): string {
    const parts = [
        BASE_PERSONA,
        `\nAnalyze the uploaded practice tests and course materials. Extract:

1. topics — What topics are covered? Estimate percentage weight for each based on question frequency.
2. styleObservations — Specific observations about the exam style (e.g. "Questions use real-world scenarios", "Multi-step calculations required").
3. questionStyle — Question format analysis: types and frequency, situational vs abstract, formatting conventions, recurring patterns.
4. instructorTendencies — What the instructor seems to value.
5. difficultyLevel — A concise assessment of the difficulty, no more than 100 characters.
6. recommendations — What students should focus on.
7. detectedQuestionCount — Count of questions on a SINGLE typical test (average if multiple tests).`,
    ];

    if (textContent) {
        parts.push(`\nExtracted text from uploaded documents:\n${textContent}`);
    }

    const guidanceBlock = buildGuidanceBlock(guidance);
    if (guidanceBlock) parts.push(guidanceBlock);

    return parts.join("\n");
}

// ---------------------------------------------------------------------------
//  Generation prompt fragment
// ---------------------------------------------------------------------------

export function buildGenerationPrompt(
    analysis: AnalysisResult,
    options?: { numQuestions?: number; examTitle?: string; timeLimit?: string },
    guidance?: ExamGuidance
): string {
    const numQuestions = clampQuestionCount(
        guidance?.exactQuestionCount ?? options?.numQuestions ?? analysis.detectedQuestionCount ?? 10
    );
    const questionCountInstruction = guidance?.exactQuestionCount !== undefined
        ? `Generate exactly ${formatQuestionCount(numQuestions)}.`
        : `Generate a practice exam with at least ${formatQuestionCount(numQuestions)}.`;
    const timeLimit = options?.timeLimit || "60 minutes";

    const styleBlock = analysis.styleObservations?.length
        ? analysis.styleObservations.map((s) => `- ${s}`).join("\n")
        : "- Match the style of the input materials";

    const questionStyleBlock = analysis.questionStyle?.prefersSituational
        ? "- Use situational/story-based questions with realistic scenarios\n- Include specific numerical values and real-world context"
        : "- Match the question style from the practice tests";

    const patternsBlock = analysis.questionStyle?.commonPatterns?.length
        ? analysis.questionStyle.commonPatterns.map((p) => `- ${p}`).join("\n")
        : "";

    const formatBlock = analysis.questionStyle?.formatNotes?.length
        ? analysis.questionStyle.formatNotes.map((f) => `- ${f}`).join("\n")
        : "- Match the format of the input practice tests";

    const topicsBlock = analysis.topics
        .map((t) => `- ${t.topic} (${t.percentage}%)`)
        .join("\n");

    const titleInstruction = options?.examTitle 
        ? `- title: Use exactly "${options.examTitle}"`
        : `- title: Generate a relevant, descriptive title for the practice exam based on the course materials and topics (e.g. "Physics 2: Electromagnetism Practice Exam").`;

    return `${BASE_PERSONA}

${questionCountInstruction} Matching the difficulty and depth of the originals is essential.

MATCH THE ORIGINAL DIFFICULTY AND LENGTH:
- Questions MUST be the SAME difficulty level as the practice tests provided
- Questions MUST be the SAME LENGTH and COMPLEXITY as the originals
- If originals have multiple parts (a, b, c, d), yours should too
- If originals require multi-step calculations, yours should too
- DO NOT simplify or shorten questions

Difficulty: ${analysis.difficultyLevel}

Style:
${styleBlock}

Question Style:
${questionStyleBlock}
${patternsBlock}

Format:
${formatBlock}

Topics (match these percentages):
${topicsBlock}
${buildGuidanceBlock(guidance)}

Exam metadata:
${titleInstruction}
- timeLimit: "${timeLimit}"
- totalPoints: 100
- Reserve $...$ and $$...$$ for LaTeX equations. For currency, write USD 50 or \\$50 so prices cannot be mistaken for math delimiters.
- For every multiple-choice question, set correctAnswer to the exact option letter (A, B, C, or D). Use an empty string for non-multiple-choice questions.`;
}

// ---------------------------------------------------------------------------
//  Gemini responseSchema definitions
// ---------------------------------------------------------------------------

export const ANALYSIS_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        topics: {
            type: Type.ARRAY,
            description: "Topics covered with percentage weights",
            items: {
                type: Type.OBJECT,
                properties: {
                    topic: { type: Type.STRING },
                    percentage: { type: Type.NUMBER },
                    subtopics: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                    },
                },
                required: ["topic", "percentage", "subtopics"],
            },
        },
        styleObservations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Specific observations about the exam style",
        },
        questionStyle: {
            type: Type.OBJECT,
            properties: {
                questionTypes: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            type: { type: Type.STRING },
                            frequency: { type: Type.NUMBER },
                        },
                        required: ["type", "frequency"],
                    },
                },
                prefersSituational: { type: Type.BOOLEAN },
                formatNotes: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                },
                commonPatterns: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                },
            },
            required: ["questionTypes", "prefersSituational", "formatNotes", "commonPatterns"],
        },
        instructorTendencies: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
        },
        difficultyLevel: { type: Type.STRING },
        recommendations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
        },
        detectedQuestionCount: {
            type: Type.INTEGER,
            description: "Number of questions on a single typical test",
        },
    },
    required: [
        "topics",
        "styleObservations",
        "questionStyle",
        "instructorTendencies",
        "difficultyLevel",
        "recommendations",
        "detectedQuestionCount",
    ],
};

export const EXAM_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        title: { type: Type.STRING },
        instructions: { type: Type.STRING },
        totalPoints: { type: Type.INTEGER },
        timeLimit: { type: Type.STRING },
        questions: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    number: { type: Type.INTEGER },
                    points: { type: Type.INTEGER },
                    type: {
                        type: Type.STRING,
                        description: "One of: multiple-choice, short-answer, free-response, calculation",
                    },
                    question: { type: Type.STRING },
                    options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                        description: "Answer options for multiple-choice questions. Empty array for non-MC.",
                        nullable: true,
                    },
                    correctAnswer: {
                        type: Type.STRING,
                        description: "Correct option letter for multiple-choice questions; empty string otherwise",
                    },
                    solution: { type: Type.STRING },
                    rationalization: { type: Type.STRING },
                    relatedTopics: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                    },
                },
                required: ["number", "points", "type", "question", "correctAnswer", "solution", "rationalization", "relatedTopics"],
            },
        },
    },
    required: ["title", "instructions", "totalPoints", "timeLimit", "questions"],
};
