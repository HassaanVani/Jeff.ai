export interface BenchmarkCriterion {
  id: string;
  label: string;
  maxPoints: number;
  evidence: string;
}

export interface BenchmarkRubric {
  version: string;
  maximumScore: number;
  criteria: BenchmarkCriterion[];
}

export interface HumanCandidateGrade {
  label: string;
  criteria: Record<string, number | null>;
  rationales: Record<string, string>;
}

export interface HumanGradeRequest {
  batchId: string;
  affirmBlind: boolean;
  grades: HumanCandidateGrade[];
}

interface BenchmarkBatch {
  benchmarkVersion: number;
  batchId: string;
  candidates: Array<{ label: string }>;
}

export const HUMAN_GRADER = {
  id: "human-pilot-001",
  family: "human",
  independent: true,
} as const;

export const HUMAN_GRADE_FILENAME = "grade-human-pilot-001.json";

export function isSafeBatchId(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export function buildHumanGradeSubmission(
  request: HumanGradeRequest,
  batch: BenchmarkBatch,
) {
  return {
    benchmarkVersion: batch.benchmarkVersion,
    batchId: batch.batchId,
    grader: HUMAN_GRADER,
    identityKeySeen: false,
    submittedAt: new Date().toISOString(),
    grades: request.grades,
  };
}

export function validateHumanGradeRequest(
  value: unknown,
  batch: BenchmarkBatch,
  rubric: BenchmarkRubric,
): { valid: boolean; issues: string[]; request?: HumanGradeRequest } {
  const issues: string[] = [];
  if (!value || typeof value !== "object") {
    return { valid: false, issues: ["The submission must be an object."] };
  }

  const request = value as Partial<HumanGradeRequest>;
  if (request.batchId !== batch.batchId) issues.push("The batch ID does not match.");
  if (request.affirmBlind !== true) issues.push("Confirm that you graded independently without viewing identities.");

  const expectedLabels = new Set(batch.candidates.map((candidate) => candidate.label));
  const grades = Array.isArray(request.grades) ? request.grades : [];
  const submittedLabels = new Set(grades.map((grade) => grade?.label));
  if (
    grades.length !== expectedLabels.size
    || submittedLabels.size !== expectedLabels.size
    || [...expectedLabels].some((label) => !submittedLabels.has(label))
  ) {
    issues.push("Score every anonymous candidate exactly once.");
  }

  for (const grade of grades) {
    if (!expectedLabels.has(grade?.label)) {
      issues.push(`Unknown candidate label: ${grade?.label || "missing"}.`);
      continue;
    }
    for (const criterion of rubric.criteria) {
      const score = grade.criteria?.[criterion.id];
      if (
        typeof score !== "number"
        || !Number.isFinite(score)
        || score < 0
        || score > criterion.maxPoints
      ) {
        issues.push(`${grade.label}: ${criterion.label} must be between 0 and ${criterion.maxPoints}.`);
      }
      if (typeof grade.rationales?.[criterion.id] !== "string" || !grade.rationales[criterion.id].trim()) {
        issues.push(`${grade.label}: ${criterion.label} needs an evidence-specific rationale.`);
      }
    }
  }

  if (issues.length > 0) return { valid: false, issues };
  return { valid: true, issues, request: request as HumanGradeRequest };
}
