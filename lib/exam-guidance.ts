export type TopicStructure = "one-topic-per-question" | "mixed-topics";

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
