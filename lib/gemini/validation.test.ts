import { describe, expect, it } from "vitest";
import type { GeneratedExam } from "./client";
import { validateExam } from "./validation";
import { normalizeBlueprint } from "../jeff/blueprint";
import type { AnalysisResult } from "./client";

function examWithAnswer(correctAnswer: string): GeneratedExam {
  return {
    title: "Practice Exam",
    instructions: "Answer every question.",
    totalPoints: 100,
    timeLimit: "60 minutes",
    questions: [{
      number: 1,
      points: 100,
      type: "multiple-choice",
      question: "Choose one.",
      options: ["First", "Second", "Third", "Fourth"],
      correctAnswer,
      solution: "B. Second is correct.",
      rationalization: "Checks the target concept.",
      relatedTopics: ["Example"],
    }],
  };
}

describe("exam validation", () => {
  it("accepts a correct multiple-choice answer key", () => {
    expect(validateExam(examWithAnswer("B"), 1).valid).toBe(true);
  });

  it("rejects an answer key that has no matching option", () => {
    const result = validateExam(examWithAnswer("Z"), 1);
    expect(result.valid).toBe(false);
    expect(result.issues).toContain("Question 1: invalid multiple-choice correctAnswer");
  });

  it("enforces exact blueprint totals, time, type, and topic", () => {
    const analysis: AnalysisResult = {
      topics: [{ topic: "Inventory", percentage: 100, subtopics: [] }],
      styleObservations: [],
      questionStyle: { questionTypes: [{ type: "calculation", frequency: 100 }], prefersSituational: false, formatNotes: [], commonPatterns: [] },
      instructorTendencies: [],
      difficultyLevel: "transfer",
      recommendations: [],
    };
    const blueprint = normalizeBlueprint(analysis, 1, { totalPoints: 20, timeLimitMinutes: 30 });
    const exam = examWithAnswer("B");
    const result = validateExam(exam, blueprint);
    expect(result.valid).toBe(false);
    expect(result.structuredIssues.map((entry) => entry.code)).toEqual(expect.arrayContaining([
      "SLOT_POINTS",
      "SLOT_TYPE",
      "SLOT_TOPIC",
      "TOTAL_POINTS",
      "TIME_LIMIT",
    ]));
  });
});
