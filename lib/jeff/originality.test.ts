import { describe, expect, it } from "vitest";
import { inspectOriginality, sourceOverlapRate } from "./originality";
import type { GeneratedExam } from "../gemini/client";

const source = "A company purchases twenty widgets on credit and later sells twelve widgets to a customer for cash.";

describe("source overlap checks", () => {
  it("detects copied stems but permits new scenarios", () => {
    expect(sourceOverlapRate(source, source)).toBe(1);
    expect(sourceOverlapRate("Explain why inventory valuation matters for a retailer.", source)).toBe(0);
  });

  it("returns a repairable compiler issue", () => {
    const exam: GeneratedExam = {
      title: "Test",
      instructions: "Answer all questions.",
      totalPoints: 10,
      timeLimit: "10 minutes",
      questions: [{
        number: 1,
        points: 10,
        type: "calculation",
        question: source,
        correctAnswer: "",
        solution: "Work shown.",
        rationalization: "Tests inventory.",
        relatedTopics: ["Inventory"],
      }],
    };
    expect(inspectOriginality(exam, source)[0]?.code).toBe("SOURCE_STEM_OVERLAP");
  });
});
