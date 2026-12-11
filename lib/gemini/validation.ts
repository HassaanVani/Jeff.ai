import type { AnalysisResult, GeneratedExam } from "./client";
import type { ExamBlueprint, ExamIssue } from "../jeff/types";

export interface ValidationResult {
    valid: boolean;
    issues: string[];
    structuredIssues: ExamIssue[];
    insufficientQuestions?: boolean;
    actualQuestionCount?: number;
}

function issue(code: string, path: string, message: string, repairable = true): ExamIssue {
    return { code, path, message, repairable, severity: "error" };
}

function normalizeStem(value: string): string {
    return (value.toLowerCase().match(/[a-z0-9]+/g) ?? []).join(" ");
}

function timeLimitMinutes(value: string): number | null {
    const match = value.match(/(\d+)\s*(minute|min|hour|hr)/i);
    if (!match) return null;
    const number = Number(match[1]);
    return /hour|hr/i.test(match[2]) ? number * 60 : number;
}

export function validateAnalysis(result: AnalysisResult): ValidationResult {
    const structuredIssues: ExamIssue[] = [];
    if (!result.topics?.length) structuredIssues.push(issue("NO_TOPICS", "topics", "No topics detected", false));
    const totalPct = result.topics?.reduce((sum, topic) => sum + (topic.percentage || 0), 0) ?? 0;
    if (totalPct < 90 || totalPct > 110) structuredIssues.push(issue("TOPIC_WEIGHT_SUM", "topics", `Topic percentages sum to ${totalPct}%`));
    if (!result.difficultyLevel?.trim()) structuredIssues.push(issue("NO_DIFFICULTY", "difficultyLevel", "Missing difficulty level"));
    if (!result.questionStyle) structuredIssues.push(issue("NO_QUESTION_STYLE", "questionStyle", "Missing question style analysis", false));
    if (!result.documentProfiles?.length) structuredIssues.push(issue("NO_DOCUMENT_PROFILES", "documentProfiles", "No document roles were confirmed", false));
    if (!result.observations?.length) structuredIssues.push(issue("NO_EVIDENCE_OBSERVATIONS", "observations", "No evidence-backed observations were produced", false));
    if (!result.forecast?.topics.length) structuredIssues.push(issue("NO_FORECAST_TOPICS", "forecast.topics", "No forecast topics were produced", false));
    if (!result.blueprint) structuredIssues.push(issue("NO_BLUEPRINT", "blueprint", "No exam blueprint was produced", false));
    if (result.blueprint) {
        if (result.blueprint.slots.length !== result.blueprint.topLevelQuestionCount) {
            structuredIssues.push(issue("BLUEPRINT_SLOT_COUNT", "blueprint.slots", "Blueprint slot count does not match question count"));
        }
        const points = result.blueprint.slots.reduce((sum, slot) => sum + slot.points, 0);
        if (points !== result.blueprint.totalPoints) structuredIssues.push(issue("BLUEPRINT_POINT_SUM", "blueprint.slots", `Blueprint slots total ${points}, expected ${result.blueprint.totalPoints}`));
        const minutes = result.blueprint.slots.reduce((sum, slot) => sum + slot.estimatedMinutes, 0);
        if (minutes !== result.blueprint.timeLimitMinutes) structuredIssues.push(issue("BLUEPRINT_TIME_SUM", "blueprint.slots", `Blueprint slots total ${minutes} minutes, expected ${result.blueprint.timeLimitMinutes}`));
    }
    const issues = structuredIssues.map((entry) => entry.message);
    if (issues.length) console.warn("Analysis validation issues:", issues);
    return { valid: issues.length === 0, issues, structuredIssues };
}

export function validateExam(exam: GeneratedExam, expected: number | ExamBlueprint): ValidationResult {
    const blueprint = typeof expected === "number" ? undefined : expected;
    const expectedCount = typeof expected === "number" ? expected : expected.topLevelQuestionCount;
    const structuredIssues: ExamIssue[] = [];

    if (exam.questions.length !== expectedCount) {
        structuredIssues.push(issue("QUESTION_COUNT", "questions", `Question count (${exam.questions.length}) does not match required count (${expectedCount})`));
    }
    if (!exam.title?.trim()) structuredIssues.push(issue("EMPTY_TITLE", "title", "Exam title is empty"));
    if (!exam.instructions?.trim()) structuredIssues.push(issue("EMPTY_INSTRUCTIONS", "instructions", "Exam instructions are empty"));

    const seenNumbers = new Set<number>();
    const seenStems = new Map<string, number>();
    for (const [index, question] of exam.questions.entries()) {
        const path = `questions[${index}]`;
        if (question.number !== index + 1) structuredIssues.push(issue("QUESTION_SEQUENCE", `${path}.number`, `Question ${question.number} should be numbered ${index + 1}`));
        if (seenNumbers.has(question.number)) structuredIssues.push(issue("DUPLICATE_NUMBER", `${path}.number`, `Duplicate question number ${question.number}`));
        seenNumbers.add(question.number);
        if (!Number.isInteger(question.points) || question.points <= 0) structuredIssues.push(issue("INVALID_POINTS", `${path}.points`, `Question ${question.number} must have positive integer points`));
        if (!question.question?.trim()) structuredIssues.push(issue("EMPTY_QUESTION", `${path}.question`, `Question ${question.number} has empty question text`));
        if (!question.solution?.trim()) structuredIssues.push(issue("MISSING_SOLUTION", `${path}.solution`, `Question ${question.number} is missing a solution`));
        if (!question.rationalization?.trim()) structuredIssues.push(issue("MISSING_RATIONALE", `${path}.rationalization`, `Question ${question.number} is missing a rationale`));
        const normalized = normalizeStem(question.question);
        if (normalized && seenStems.has(normalized)) structuredIssues.push(issue("DUPLICATE_STEM", `${path}.question`, `Question ${question.number} duplicates question ${seenStems.get(normalized)}`));
        else if (normalized) seenStems.set(normalized, question.number);
        if (question.type === "multiple-choice") {
            if (!question.options || question.options.length < 2) structuredIssues.push(issue("MISSING_OPTIONS", `${path}.options`, `Question ${question.number} needs at least two options`));
            const answer = question.correctAnswer?.trim().toUpperCase();
            if (!answer || !/^[A-Z]$/.test(answer) || !question.options?.[answer.charCodeAt(0) - 65]) {
                structuredIssues.push(issue("INVALID_MC_ANSWER", `${path}.correctAnswer`, `Question ${question.number}: invalid multiple-choice correctAnswer`));
            }
        } else if (question.correctAnswer?.trim()) {
            structuredIssues.push(issue("NON_MC_ANSWER_KEY", `${path}.correctAnswer`, `Question ${question.number} must use an empty correctAnswer`));
        }
        const slot = blueprint?.slots[index];
        if (slot) {
            if (question.points !== slot.points) structuredIssues.push(issue("SLOT_POINTS", `${path}.points`, `Question ${question.number} has ${question.points} points; blueprint requires ${slot.points}`));
            if (question.type !== slot.questionType) structuredIssues.push(issue("SLOT_TYPE", `${path}.type`, `Question ${question.number} type ${question.type} does not match ${slot.questionType}`));
            const relatedTopics = question.relatedTopics.filter((related) => related.trim());
            if (!relatedTopics.length || !slot.topics.some((topic) => topic === "Course material" || relatedTopics.some((related) => related.toLowerCase().includes(topic.toLowerCase()) || topic.toLowerCase().includes(related.toLowerCase())))) {
                structuredIssues.push(issue("SLOT_TOPIC", `${path}.relatedTopics`, `Question ${question.number} does not identify its blueprint topic`));
            }
        }
    }

    const pointSum = exam.questions.reduce((sum, question) => sum + (question.points || 0), 0);
    const requiredPoints = blueprint?.totalPoints ?? exam.totalPoints;
    if (exam.totalPoints !== requiredPoints) structuredIssues.push(issue("TOTAL_POINTS", "totalPoints", `Exam totalPoints is ${exam.totalPoints}; required value is ${requiredPoints}`));
    if (pointSum !== exam.totalPoints) structuredIssues.push(issue("POINT_SUM", "questions", `Question points sum to ${pointSum}; exam totalPoints is ${exam.totalPoints}`));
    if (blueprint) {
        const minutes = timeLimitMinutes(exam.timeLimit);
        if (minutes !== blueprint.timeLimitMinutes) structuredIssues.push(issue("TIME_LIMIT", "timeLimit", `Exam time limit is ${exam.timeLimit}; blueprint requires ${blueprint.timeLimitMinutes} minutes`));
    }

    const issues = structuredIssues.map((entry) => entry.message);
    if (issues.length) console.warn("Exam validation issues:", issues);
    return {
        valid: structuredIssues.length === 0,
        issues,
        structuredIssues,
        insufficientQuestions: exam.questions.length < expectedCount,
        actualQuestionCount: exam.questions.length,
    };
}
