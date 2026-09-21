import { describe, expect, it } from "vitest";
import { blueprintInvariantIssues, makeBlueprintHarder, normalizeBlueprint } from "./blueprint";
import type { AnalysisResult } from "../gemini/client";

const analysis: AnalysisResult = {
  topics: [
    { topic: "Inventory", percentage: 60, subtopics: [] },
    { topic: "Revenue", percentage: 40, subtopics: [] },
  ],
  styleObservations: [],
  questionStyle: {
    questionTypes: [{ type: "calculation", frequency: 100 }],
    prefersSituational: true,
    formatNotes: [],
    commonPatterns: ["Short business scenarios"],
  },
  instructorTendencies: [],
  difficultyLevel: "transfer",
  recommendations: [],
};

describe("exam blueprint normalization", () => {
  it("creates exact point and time sums for awkward totals", () => {
    const blueprint = normalizeBlueprint(analysis, 7, { totalPoints: 95, timeLimitMinutes: 83 });
    expect(blueprint.slots).toHaveLength(7);
    expect(blueprint.slots.reduce((sum, slot) => sum + slot.points, 0)).toBe(95);
    expect(blueprint.slots.reduce((sum, slot) => sum + slot.estimatedMinutes, 0)).toBe(83);
    expect(blueprintInvariantIssues(blueprint)).toEqual([]);
  });

  it("clamps unsafe question counts", () => {
    expect(normalizeBlueprint(analysis, -20).topLevelQuestionCount).toBe(1);
    expect(normalizeBlueprint(analysis, 500).topLevelQuestionCount).toBe(30);
  });

  it("raises difficulty without changing the inferred exam structure or source blueprint", () => {
    const predicted = normalizeBlueprint(analysis, 7, { totalPoints: 95, timeLimitMinutes: 83 });
    const harder = makeBlueprintHarder(predicted);

    expect(blueprintInvariantIssues(harder)).toEqual([]);
    expect(harder.slots.map((slot) => slot.difficulty)).toEqual(Array(7).fill("synthesis"));
    expect(harder.slots.every((slot) => slot.multiStep && slot.requiresExplanation)).toBe(true);
    expect(harder.slots.map((slot) => [slot.number, slot.topics, slot.questionType, slot.points, slot.estimatedMinutes, slot.subpartCount, slot.stylePattern, slot.evidence]))
      .toEqual(predicted.slots.map((slot) => [slot.number, slot.topics, slot.questionType, slot.points, slot.estimatedMinutes, slot.subpartCount, slot.stylePattern, slot.evidence]));
    expect(predicted.slots[0].difficulty).toBe("transfer");
  });
});
