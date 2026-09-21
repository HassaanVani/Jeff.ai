import { clampQuestionCount } from "../exam-guidance";
import type { AnalysisResult } from "../gemini/client";
import type { BlueprintSlot, ExamBlueprint } from "./types";

function distribute(total: number, count: number): number[] {
  const safeCount = Math.max(1, count);
  const base = Math.floor(total / safeCount);
  let remainder = total - base * safeCount;
  return Array.from({ length: safeCount }, () => base + (remainder-- > 0 ? 1 : 0));
}

function fallbackSlot(analysis: AnalysisResult, number: number, points: number, minutes: number): BlueprintSlot {
  const topic = analysis.topics[(number - 1) % Math.max(1, analysis.topics.length)]?.topic ?? "Course material";
  const preferredType = analysis.questionStyle.questionTypes
    .slice()
    .sort((a, b) => b.frequency - a.frequency)[0]?.type;
  const questionType: BlueprintSlot["questionType"] =
    preferredType === "multiple-choice" || preferredType === "short-answer" ||
    preferredType === "free-response" || preferredType === "calculation"
      ? preferredType
      : "free-response";
  return {
    number,
    topics: [topic],
    questionType,
    points,
    estimatedMinutes: minutes,
    subpartCount: 1,
    difficulty: "transfer",
    requiresDiagram: false,
    requiresExplanation: questionType !== "multiple-choice",
    multiStep: questionType === "calculation" || questionType === "free-response",
    stylePattern: analysis.questionStyle.commonPatterns[0] ?? "Match the observed assessment style",
    evidence: [],
  };
}

export function normalizeBlueprint(
  analysis: AnalysisResult,
  requestedCount?: number,
  overrides?: { totalPoints?: number; timeLimitMinutes?: number }
): ExamBlueprint {
  const source = analysis.blueprint;
  const count = clampQuestionCount(requestedCount ?? source?.topLevelQuestionCount ?? analysis.detectedQuestionCount ?? 10);
  const totalPoints = Math.max(count, Math.round(overrides?.totalPoints ?? source?.totalPoints ?? analysis.forecast?.structure.totalPoints ?? 100));
  const timeLimitMinutes = Math.max(1, Math.round(overrides?.timeLimitMinutes ?? source?.timeLimitMinutes ?? analysis.forecast?.structure.timeLimitMinutes ?? 60));
  const points = distribute(totalPoints, count);
  const minutes = distribute(timeLimitMinutes, count);
  const slots = Array.from({ length: count }, (_, index) => {
    const existing = source?.slots[index];
    const fallback = fallbackSlot(analysis, index + 1, points[index], minutes[index]);
    if (!existing) return fallback;
    const questionType = ["multiple-choice", "short-answer", "free-response", "calculation"].includes(existing.questionType)
      ? existing.questionType
      : fallback.questionType;
    const difficulty = ["routine", "transfer", "synthesis"].includes(existing.difficulty)
      ? existing.difficulty
      : fallback.difficulty;
    return {
      ...fallback,
      ...existing,
      number: index + 1,
      topics: Array.isArray(existing.topics) && existing.topics.some((topic) => typeof topic === "string" && topic.trim())
        ? existing.topics.filter((topic) => typeof topic === "string" && topic.trim())
        : fallback.topics,
      questionType,
      difficulty,
      points: points[index],
      estimatedMinutes: minutes[index],
      subpartCount: Number.isInteger(existing.subpartCount) && existing.subpartCount >= 0 ? existing.subpartCount : fallback.subpartCount,
      stylePattern: typeof existing.stylePattern === "string" && existing.stylePattern.trim() ? existing.stylePattern : fallback.stylePattern,
      evidence: Array.isArray(existing.evidence) ? existing.evidence : [],
      requiresDiagram: existing.requiresDiagram === true,
      requiresExplanation: existing.requiresExplanation === true,
      multiStep: existing.multiStep === true,
    };
  });
  const confidence = source?.confidence === "medium" || source?.confidence === "high" ? source.confidence : "low";
  return {
    version: 1,
    topLevelQuestionCount: count,
    totalPoints,
    timeLimitMinutes,
    instructions: source?.instructions ?? analysis.forecast?.structure.instructions ?? [],
    confidence: source ? confidence : analysis.forecast?.confidence === "medium" || analysis.forecast?.confidence === "high"
      ? analysis.forecast.confidence
      : "low",
    uncertainties: source?.uncertainties ?? analysis.forecast?.uncertainties ?? ["Assessment structure used product fallbacks."],
    slots,
  };
}

export function makeBlueprintHarder(blueprint: ExamBlueprint): ExamBlueprint {
  return {
    ...blueprint,
    slots: blueprint.slots.map((slot) => ({
      ...slot,
      difficulty: "synthesis" as const,
      multiStep: true,
      requiresExplanation: true,
    })),
  };
}

export function blueprintInvariantIssues(blueprint: ExamBlueprint): string[] {
  const issues: string[] = [];
  if (blueprint.slots.length !== blueprint.topLevelQuestionCount) issues.push("Blueprint slot count does not match top-level question count");
  if (blueprint.slots.reduce((sum, slot) => sum + slot.points, 0) !== blueprint.totalPoints) issues.push("Blueprint points do not sum to total points");
  if (blueprint.slots.reduce((sum, slot) => sum + slot.estimatedMinutes, 0) !== blueprint.timeLimitMinutes) issues.push("Blueprint minutes do not sum to time limit");
  if (blueprint.slots.some((slot, index) => slot.number !== index + 1)) issues.push("Blueprint slot numbers are not sequential");
  return issues;
}
