import { describe, expect, it } from "vitest";
import { buildAnalysisPrompt, buildGenerationPrompt, buildVerificationPrompt } from "./prompts";
import type { AnalysisResult } from "./client";
import { normalizeBlueprint } from "../jeff/blueprint";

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
    const blueprint = normalizeBlueprint(analysis, 12);
    const prompt = buildGenerationPrompt(
      analysis,
      blueprint,
      undefined,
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
    const generationPrompt = buildGenerationPrompt(analysis, normalizeBlueprint(analysis), undefined, guidance);

    for (const prompt of [analysisPrompt, generationPrompt]) {
      expect(prompt).toMatch(/Combine related topics|mixed-topics/i);
      expect(prompt).toMatch(/Every question (requires|must require) multiple/i);
      expect(prompt).toContain("Include one adjusting-entry scenario");
    }
  });

  it("sanity-checks inferred and explicit question counts", () => {
    const high = { ...analysis, detectedQuestionCount: 500 };
    expect(buildGenerationPrompt(high, normalizeBlueprint(high)))
      .toContain("exactly 30 questions");
    expect(buildGenerationPrompt(analysis, normalizeBlueprint(analysis, -4), undefined, { exactQuestionCount: -4 }))
      .toContain("exactly 1 question");
  });

  it("requests above-prediction difficulty without adding off-course material", () => {
    const blueprint = normalizeBlueprint(analysis, 8);
    const ordinary = buildGenerationPrompt(analysis, blueprint);
    const harder = buildGenerationPrompt(analysis, blueprint, { harderThanExpected: true });

    expect(ordinary).not.toContain("Harder than expected mode");
    expect(harder).toContain("Harder than expected mode");
    expect(harder).toContain("uploaded course scope");
    expect(harder).toContain("synthesis, unfamiliar applications, and several justified reasoning steps");
  });

  it("limits verifier prompts to the requested batch", () => {
    const exam = {
      title: "Practice",
      instructions: "Answer all questions.",
      totalPoints: 20,
      timeLimit: "20 minutes",
      questions: [1, 2].map((number) => ({
        number,
        points: 10,
        type: "calculation" as const,
        question: `Question ${number}`,
        correctAnswer: "",
        solution: `Solution ${number}`,
        rationalization: "Rationale",
        relatedTopics: ["Topic"],
      })),
    };
    const prompt = buildVerificationPrompt(exam, [2]);
    expect(prompt).toContain("Question 2");
    expect(prompt).not.toContain("Question 1");
  });
});
