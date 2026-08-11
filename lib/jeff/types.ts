export const DOCUMENT_ROLES = [
  "auto",
  "past-exam",
  "practice-exam",
  "solutions",
  "lecture-notes",
  "review-sheet",
  "syllabus",
  "assignment",
  "textbook",
  "other",
] as const;

export type DocumentRole = (typeof DOCUMENT_ROLES)[number];
export type ResolvedDocumentRole = Exclude<DocumentRole, "auto">;
export type ForecastConfidence = "low" | "medium" | "high";
export type BlueprintDifficulty = "routine" | "transfer" | "synthesis";

export interface EvidenceReference {
  documentName: string;
  page?: number;
  description: string;
}

export interface DocumentProfile {
  name: string;
  role: ResolvedDocumentRole;
  roleSource: "student" | "inferred";
  summary: string;
}

export interface EvidenceBackedObservation {
  observation: string;
  evidence: EvidenceReference[];
}

export interface AssessmentStructure {
  topLevelQuestionCount: number;
  totalPoints: number;
  timeLimitMinutes: number;
  typicalSubparts: number;
  instructions: string[];
}

export interface ForecastTopic {
  topic: string;
  percentage: number;
  rationale: string;
  evidence: EvidenceReference[];
}

export interface BlueprintSlot {
  number: number;
  topics: string[];
  questionType: "multiple-choice" | "short-answer" | "free-response" | "calculation";
  points: number;
  estimatedMinutes: number;
  subpartCount: number;
  difficulty: BlueprintDifficulty;
  requiresDiagram: boolean;
  requiresExplanation: boolean;
  multiStep: boolean;
  stylePattern: string;
  evidence: EvidenceReference[];
}

export interface ExamBlueprint {
  version: 1;
  topLevelQuestionCount: number;
  totalPoints: number;
  timeLimitMinutes: number;
  instructions: string[];
  confidence: ForecastConfidence;
  uncertainties: string[];
  slots: BlueprintSlot[];
}

export interface ExamForecast {
  structure: AssessmentStructure;
  topics: ForecastTopic[];
  confidence: ForecastConfidence;
  uncertainties: string[];
}

export interface ExamIssue {
  code: string;
  severity: "warning" | "error";
  path: string;
  message: string;
  repairable: boolean;
}

export interface SolutionVerification {
  questionNumber: number;
  status: "verified" | "disputed" | "unverifiable";
  independentAnswer: string;
  issues: Array<{
    type: "arithmetic" | "logic" | "ambiguity" | "missing-step" | "unsupported-claim";
    description: string;
  }>;
}

export interface GenerationTrace {
  pipelineVersion: 2;
  repaired: boolean;
  repairAttempts: number;
  validationIssues: ExamIssue[];
  verification: SolutionVerification[];
  originalityWarnings: ExamIssue[];
  modelCalls: number;
  modelIds: string[];
}

export interface AttemptQuestionResult {
  questionNumber: number;
  topics: string[];
  correct?: boolean;
  partial?: boolean;
  answered: boolean;
}

export interface PracticeAttempt {
  id: string;
  examId: string;
  completedAt: string;
  questions: AttemptQuestionResult[];
}

export interface MasteryTopic {
  topic: string;
  attempts: number;
  earned: number;
  possible: number;
  mastery: number;
}
