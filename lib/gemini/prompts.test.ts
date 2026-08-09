import { describe, expect, it } from "vitest";
import { buildAnalysisPrompt, buildGenerationPrompt } from "./prompts";
import type { AnalysisResult } from "./client";

const analysis: AnalysisResult = {
  topics: [{ topic: "Revenue recognition", percentage: 100, subtopics: [] }],
  styleObservations: ["Concise questions"],
  questionStyle: {
    questionTypes: [{ type: "calculation", frequency: 100 }],
    prefersSituational: false,
    formatNotes: [],
    commonPatterns: [],
  },
  instructorTendencies: [],
  difficultyLevel: "intermediate",
  recommendations: [],
  detectedQuestionCount: 8,
};

describe("exam guidance prompts", () => {
  it("gives an explicit question count priority over detected and default counts", () => {
    const prompt = buildGenerationPrompt(
      analysis,
      { numQuestions: 10 },
      { exactQuestionCount: 12 }
    );

    expect(prompt).toContain("Generate exactly 12 questions");
    expect(prompt).not.toContain("at least 12 questions");
    expect(prompt).not.toContain("at least 8 questions");
  });

  it("adds structured and freeform guidance to analysis and generation", () => {
    const guidance = {
      topicStructure: "mixed-topics" as const,
      everyQuestionMultiStep: true,
      additionalInstructions: "Include one adjusting-entry scenario.",
    };

    const analysisPrompt = buildAnalysisPrompt(undefined, guidance);
    const generationPrompt = buildGenerationPrompt(analysis, undefined, guidance);

    for (const prompt of [analysisPrompt, generationPrompt]) {
      expect(prompt).toContain("combine multiple related topics");
      expect(prompt).toContain("Every question must require multiple");
      expect(prompt).toContain("Include one adjusting-entry scenario");
    }
  });

  it("sanity-checks inferred and explicit question counts", () => {
    expect(buildGenerationPrompt({ ...analysis, detectedQuestionCount: 500 }))
      .toContain("at least 30 questions");
    expect(buildGenerationPrompt(analysis, undefined, { exactQuestionCount: -4 }))
      .toContain("exactly 1 question");
  });
});
