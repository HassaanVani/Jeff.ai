import type { AnalysisResult, GeneratedExam } from "./client";

export interface ValidationResult {
    valid: boolean;
    issues: string[];
    insufficientQuestions?: boolean;
    actualQuestionCount?: number;
}

/**
 * Validate analysis output for structural integrity.
 * Lenient — logs issues but only fails on critical problems.
 */
export function validateAnalysis(result: AnalysisResult): ValidationResult {
    const issues: string[] = [];

    if (!result.topics || result.topics.length === 0) {
        issues.push("No topics detected");
    } else {
        const totalPct = result.topics.reduce((sum, t) => sum + (t.percentage || 0), 0);
        if (totalPct < 50 || totalPct > 150) {
            issues.push(`Topic percentages sum to ${totalPct}% (expected ~100%)`);
        }
    }

    if (!result.difficultyLevel || result.difficultyLevel.trim() === "") {
        issues.push("Missing difficulty level");
    }

    if (!result.questionStyle) {
        issues.push("Missing question style analysis");
    }

    // Analysis validation is lenient — warn but don't block
    if (issues.length > 0) {
        console.warn("Analysis validation issues:", issues);
    }

    return { valid: issues.length === 0, issues };
}

/**
 * Validate generated exam output.
 * Stricter than analysis — catches problems that would break the UI.
 */
export function validateExam(
    exam: GeneratedExam,
    expectedCount: number
): ValidationResult {
    const issues: string[] = [];
    let insufficientQuestions = false;

    // Question count — just flag it, don't consider it an invalidating issue
    if (exam.questions.length < expectedCount) {
        insufficientQuestions = true;
    }

    // Sequential question numbers
    const numbers = exam.questions.map((q) => q.number);
    const uniqueNumbers = new Set(numbers);
    if (uniqueNumbers.size !== numbers.length) {
        issues.push("Duplicate question numbers detected");
    }

    // Required fields on each question
    for (const q of exam.questions) {
        if (!q.question || q.question.trim() === "") {
            issues.push(`Question ${q.number}: empty question text`);
        }
        if (!q.solution || q.solution.trim() === "") {
            issues.push(`Question ${q.number}: missing solution`);
        }
        if (!q.rationalization || q.rationalization.trim() === "") {
            issues.push(`Question ${q.number}: missing rationalization`);
        }
        if (q.type === "multiple-choice") {
            if (!q.options || q.options.length < 2) {
                issues.push(
                    `Question ${q.number}: MC question needs at least 2 options`
                );
            }
            const answer = q.correctAnswer?.trim().toUpperCase();
            if (!answer || !/^[A-Z]$/.test(answer) || !q.options?.[answer.charCodeAt(0) - 65]) {
                issues.push(`Question ${q.number}: invalid multiple-choice correctAnswer`);
            }
        }
    }

    // Point totals — tolerance of ±10
    const pointSum = exam.questions.reduce((sum, q) => sum + (q.points || 0), 0);
    if (Math.abs(pointSum - exam.totalPoints) > 10) {
        issues.push(
            `Point sum (${pointSum}) doesn't match totalPoints (${exam.totalPoints})`
        );
    }

    if (issues.length > 0) {
        console.warn("Exam validation issues:", issues);
    }

    return { 
        valid: issues.length === 0, 
        issues, 
        insufficientQuestions, 
        actualQuestionCount: exam.questions.length 
    };
}
