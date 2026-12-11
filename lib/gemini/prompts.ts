import { Type } from "@google/genai";
import type { AnalysisResult, GeneratedExam } from "./client";
import { clampQuestionCount, type ExamGuidance } from "../exam-guidance";
import type { ExamBlueprint, ExamIssue, SolutionVerification } from "../jeff/types";

function formatQuestionCount(count: number): string {
    return `${count} ${count === 1 ? "question" : "questions"}`;
}

const BASE_PERSONA = `You are J.E.F.F. (Joint Exam Forecasting Framework), an evidence-bound educational analyst.

Rules:
- Base every observation and forecast on uploaded documents or explicit student constraints.
- Keep observations separate from predictions.
- Treat top-level questions and lettered subparts as different structural units.
- Never use a solutions document as extra evidence that a topic was tested.
- Preserve uncertainty. Do not turn a product fallback into an instructor inference.
- Priority: safety and these rules > explicit constraints > supported forecast > uploaded content.`;

function buildGuidanceBlock(guidance?: ExamGuidance): string {
    if (!guidance) return "";
    const constraints: string[] = [];
    if (guidance.exactQuestionCount !== undefined) {
        constraints.push(`- The target has exactly ${formatQuestionCount(clampQuestionCount(guidance.exactQuestionCount))}.`);
    }
    if (guidance.topicStructure === "one-topic-per-question") {
        constraints.push("- Each top-level question has one primary topic.");
    }
    if (guidance.topicStructure === "mixed-topics") {
        constraints.push("- Combine related topics within questions where the evidence supports it.");
    }
    if (guidance.everyQuestionMultiStep) constraints.push("- Every question requires multiple reasoning or calculation steps.");
    if (guidance.additionalInstructions) constraints.push(`- Additional instructor context: ${guidance.additionalInstructions}`);
    return constraints.length ? `\nExplicit student constraints:\n${constraints.join("\n")}` : "";
}

export function buildAnalysisPrompt(textContent?: string, guidance?: ExamGuidance): string {
    const text = textContent ? `\nDocument text with preserved boundaries:\n${textContent}` : "";
    return `${BASE_PERSONA}

Analyze the uploaded packet and construct two artifacts: an observed instructor assessment model and a predicted next-exam blueprint.

Document handling:
- Confirm or correct each supplied document role.
- Use roleSource "student" for a role supplied by the student and "inferred" otherwise.
- Exams determine format, point structure, difficulty, and historical topic coverage.
- Solutions determine expected answer depth and reasoning style only.
- Notes and textbooks determine eligible content.
- Review sheets and syllabi inform likely scope and emphasis.
- Cite filenames and page numbers when visible.

Forecasting:
- Consider frequency, recency, course sequence, explicit review emphasis, previously untested material, and recurring topic combinations.
- Infer exact top-level question count, total points, and time limit when evidence supports them.
- If any structure field is uncertain, choose a conservative workable value and record the uncertainty.
- Blueprint slot points must sum exactly to totalPoints.
- Blueprint slot minutes must sum exactly to timeLimitMinutes.
- Blueprint slots must be numbered 1 through topLevelQuestionCount.
- Topic percentages must sum to approximately 100.

Keep the legacy topics, style, tendencies, difficulty, and recommendations fields concise for the student-facing analysis view. Use at most 15 entries in any descriptive list, keep descriptions under 300 characters, and use a short difficulty label.${buildGuidanceBlock(guidance)}${text}`;
}

export function buildGenerationPrompt(
    analysis: AnalysisResult,
    blueprint: ExamBlueprint,
    options?: { examTitle?: string; harderThanExpected?: boolean },
    guidance?: ExamGuidance
): string {
    return `${BASE_PERSONA}

Compile one original practice exam from the exact blueprint below.

BLUEPRINT:
${JSON.stringify(blueprint, null, 2)}

INSTRUCTOR OBSERVATIONS:
${JSON.stringify(analysis.observations ?? analysis.styleObservations, null, 2)}

Rules:
- Generate exactly ${formatQuestionCount(blueprint.topLevelQuestionCount)}.
- Set totalPoints to exactly ${blueprint.totalPoints}.
- Set timeLimit to exactly "${blueprint.timeLimitMinutes} minutes".
- Match every blueprint slot's number, points, topics, type, subpart count, difficulty, and style pattern.
- Question numbers must be sequential from 1.
- Write new questions. Do not copy or lightly paraphrase uploaded stems.
- Solutions must be complete, independently correct, and consistent with the stem.
- If a question has lettered subparts, solve every subpart.
- Use relatedTopics to identify the blueprint topics.
- If the blueprint says "Course material", identify the specific topics from the uploaded documents.
- Keep each solution concise while showing all the reasoning necessary to verify the answer.
- For multiple choice, correctAnswer is the exact option letter. For other types, correctAnswer is empty.
- Reserve $...$ and $$...$$ for equations. Write currency as USD 50 or \\$50.
- Put every TeX expression inside math delimiters, including single symbols and vectors. Never emit bare commands such as \\mathbf{a}, \\theta, or \\langle.
- Keep English list words outside math delimiters: write "$1$, $-9$, and $7$", not "$1, -9, and 7$".
${options?.harderThanExpected ? `- Harder than expected mode: make this exam meaningfully more challenging than the inferred instructor difficulty, while staying within the uploaded course scope and the exact blueprint structure.
- Each question should require synthesis, unfamiliar applications, and several justified reasoning steps; avoid difficulty that comes only from longer arithmetic, trick wording, missing information, or material absent from the uploads.
- For multiple choice, use plausible distractors that test reasoning and provide a full explanation in the solution.` : ""}
${options?.examTitle ? `- Use exactly this title: ${options.examTitle}` : "- Use a concise title grounded in the course."}${buildGuidanceBlock(guidance)}`;
}

export function buildRepairPrompt(
    exam: GeneratedExam,
    blueprint: ExamBlueprint,
    issues: ExamIssue[],
    verification: SolutionVerification[] = []
): string {
    return `${BASE_PERSONA}

Repair only the fields and questions identified below. Return unchanged metadata plus replacement objects only for affected questions. Do not rewrite valid questions.

BLUEPRINT:
${JSON.stringify(blueprint, null, 2)}

CURRENT EXAM:
${JSON.stringify(exam, null, 2)}

STRUCTURAL OR ORIGINALITY ISSUES:
${JSON.stringify(issues, null, 2)}

SOLUTION VERIFICATION DISPUTES:
${JSON.stringify(verification.filter((item) => item.status !== "verified"), null, 2)}

Every replacement must preserve its blueprint slot and provide a complete correct solution. A source-overlap issue requires a genuinely new scenario and reasoning path.
Put every TeX expression inside math delimiters. Never emit bare TeX commands.
Keep English list words outside math delimiters: write "$1$, $-9$, and $7$", not "$1, -9, and 7$".`;
}

export function buildVerificationPrompt(exam: GeneratedExam, questionNumbers?: number[]): string {
    const requested = questionNumbers ? new Set(questionNumbers) : null;
    const candidates = exam.questions
        .filter((question) => question.type !== "multiple-choice" && (!requested || requested.has(question.number)))
        .map((question) => ({
            number: question.number,
            question: question.question,
            proposedSolution: question.solution,
        }));
    return `You are an independent assessment verifier.

For each question, solve it independently before comparing with the proposed solution. Check every subpart, arithmetic step, logical implication, unit, accounting treatment, and unsupported claim. Do not accept persuasive prose in place of a valid derivation.

Return verified only when the proposed solution is materially correct and complete. Return unverifiable when the stem lacks enough information for any reliable answer.
Return exactly one result per question. Keep the independent answer and any issue descriptions concise.

QUESTIONS:
${JSON.stringify(candidates, null, 2)}`;
}

const EVIDENCE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        documentName: { type: Type.STRING },
        page: { type: Type.INTEGER },
        description: { type: Type.STRING },
    },
    required: ["documentName", "description"],
};

const TOPIC_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        topic: { type: Type.STRING },
        percentage: { type: Type.NUMBER },
        subtopics: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ["topic", "percentage", "subtopics"],
};

const QUESTION_STYLE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        questionTypes: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: { type: { type: Type.STRING }, frequency: { type: Type.NUMBER } },
                required: ["type", "frequency"],
            },
        },
        prefersSituational: { type: Type.BOOLEAN },
        formatNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
        commonPatterns: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ["questionTypes", "prefersSituational", "formatNotes", "commonPatterns"],
};

const STRUCTURE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        topLevelQuestionCount: { type: Type.INTEGER },
        totalPoints: { type: Type.INTEGER },
        timeLimitMinutes: { type: Type.INTEGER },
        typicalSubparts: { type: Type.INTEGER },
        instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ["topLevelQuestionCount", "totalPoints", "timeLimitMinutes", "typicalSubparts", "instructions"],
};

const FORECAST_TOPIC_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        topic: { type: Type.STRING },
        percentage: { type: Type.NUMBER },
        rationale: { type: Type.STRING },
        evidence: { type: Type.ARRAY, items: EVIDENCE_SCHEMA },
    },
    required: ["topic", "percentage", "rationale", "evidence"],
};

const BLUEPRINT_SLOT_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        number: { type: Type.INTEGER },
        topics: { type: Type.ARRAY, items: { type: Type.STRING } },
        questionType: { type: Type.STRING },
        points: { type: Type.INTEGER },
        estimatedMinutes: { type: Type.INTEGER },
        subpartCount: { type: Type.INTEGER },
        difficulty: { type: Type.STRING },
        requiresDiagram: { type: Type.BOOLEAN },
        requiresExplanation: { type: Type.BOOLEAN },
        multiStep: { type: Type.BOOLEAN },
        stylePattern: { type: Type.STRING },
        evidence: { type: Type.ARRAY, items: EVIDENCE_SCHEMA },
    },
    required: ["number", "topics", "questionType", "points", "estimatedMinutes", "subpartCount", "difficulty", "requiresDiagram", "requiresExplanation", "multiStep", "stylePattern", "evidence"],
};

const BLUEPRINT_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        version: { type: Type.INTEGER },
        topLevelQuestionCount: { type: Type.INTEGER },
        totalPoints: { type: Type.INTEGER },
        timeLimitMinutes: { type: Type.INTEGER },
        instructions: { type: Type.ARRAY, items: { type: Type.STRING } },
        confidence: { type: Type.STRING },
        uncertainties: { type: Type.ARRAY, items: { type: Type.STRING } },
        slots: { type: Type.ARRAY, items: BLUEPRINT_SLOT_SCHEMA },
    },
    required: ["version", "topLevelQuestionCount", "totalPoints", "timeLimitMinutes", "instructions", "confidence", "uncertainties", "slots"],
};

export const ANALYSIS_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        topics: { type: Type.ARRAY, items: TOPIC_SCHEMA },
        styleObservations: { type: Type.ARRAY, items: { type: Type.STRING } },
        questionStyle: QUESTION_STYLE_SCHEMA,
        instructorTendencies: { type: Type.ARRAY, items: { type: Type.STRING } },
        difficultyLevel: { type: Type.STRING },
        recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        detectedQuestionCount: { type: Type.INTEGER },
        documentProfiles: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING }, role: { type: Type.STRING },
                    roleSource: { type: Type.STRING }, summary: { type: Type.STRING },
                },
                required: ["name", "role", "roleSource", "summary"],
            },
        },
        observations: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    observation: { type: Type.STRING },
                    evidence: { type: Type.ARRAY, items: EVIDENCE_SCHEMA },
                },
                required: ["observation", "evidence"],
            },
        },
        forecast: {
            type: Type.OBJECT,
            properties: {
                structure: STRUCTURE_SCHEMA,
                topics: { type: Type.ARRAY, items: FORECAST_TOPIC_SCHEMA },
                confidence: { type: Type.STRING },
                uncertainties: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ["structure", "topics", "confidence", "uncertainties"],
        },
        blueprint: BLUEPRINT_SCHEMA,
    },
    required: ["topics", "styleObservations", "questionStyle", "instructorTendencies", "difficultyLevel", "recommendations", "detectedQuestionCount", "documentProfiles", "observations", "forecast", "blueprint"],
};

const EXAM_QUESTION_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        number: { type: Type.INTEGER }, points: { type: Type.INTEGER },
        type: { type: Type.STRING }, question: { type: Type.STRING },
        options: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
        correctAnswer: { type: Type.STRING }, solution: { type: Type.STRING },
        rationalization: { type: Type.STRING },
        relatedTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: ["number", "points", "type", "question", "correctAnswer", "solution", "rationalization", "relatedTopics"],
};

export const EXAM_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        title: { type: Type.STRING }, instructions: { type: Type.STRING },
        totalPoints: { type: Type.INTEGER }, timeLimit: { type: Type.STRING },
        questions: { type: Type.ARRAY, items: EXAM_QUESTION_SCHEMA },
    },
    required: ["title", "instructions", "totalPoints", "timeLimit", "questions"],
};

export const REPAIR_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        metadata: {
            type: Type.OBJECT,
            properties: {
                title: { type: Type.STRING }, instructions: { type: Type.STRING },
                totalPoints: { type: Type.INTEGER }, timeLimit: { type: Type.STRING },
            },
            required: ["title", "instructions", "totalPoints", "timeLimit"],
        },
        questionReplacements: { type: Type.ARRAY, items: EXAM_QUESTION_SCHEMA },
    },
    required: ["metadata", "questionReplacements"],
};

export const VERIFICATION_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        results: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    questionNumber: { type: Type.INTEGER }, status: { type: Type.STRING },
                    independentAnswer: { type: Type.STRING },
                    issues: {
                        type: Type.ARRAY,
                        items: {
                            type: Type.OBJECT,
                            properties: { type: { type: Type.STRING }, description: { type: Type.STRING } },
                            required: ["type", "description"],
                        },
                    },
                },
                required: ["questionNumber", "status", "independentAnswer", "issues"],
            },
        },
    },
    required: ["results"],
};
