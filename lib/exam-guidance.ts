export type TopicStructure = "one-topic-per-question" | "mixed-topics";

export const MIN_QUESTION_COUNT = 1;
export const MAX_QUESTION_COUNT = 30;
export const DEFAULT_QUESTION_COUNT = 10;

export function clampQuestionCount(
  value: number,
  fallback = DEFAULT_QUESTION_COUNT
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(
    MAX_QUESTION_COUNT,
    Math.max(MIN_QUESTION_COUNT, Math.round(value))
  );
}

export interface ExamGuidance {
  exactQuestionCount?: number;
  topicStructure?: TopicStructure;
  everyQuestionMultiStep?: boolean;
  additionalInstructions?: string;
}

export function hasExamGuidance(guidance: ExamGuidance): boolean {
  return guidance.exactQuestionCount !== undefined ||
    guidance.topicStructure !== undefined ||
    guidance.everyQuestionMultiStep === true ||
    Boolean(guidance.additionalInstructions?.trim());
}
