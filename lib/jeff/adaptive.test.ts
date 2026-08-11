import { describe, expect, it } from "vitest";
import { summarizeMastery } from "./adaptive";

describe("mastery summaries", () => {
  it("keeps weak topics first and gives partial credit", () => {
    const result = summarizeMastery([{
      id: "attempt-1",
      examId: "exam-1",
      completedAt: "2026-08-09T00:00:00.000Z",
      questions: [
        { questionNumber: 1, topics: ["Inventory"], correct: false, answered: true },
        { questionNumber: 2, topics: ["Revenue"], partial: true, answered: true },
        { questionNumber: 3, topics: ["Revenue"], correct: true, answered: true },
      ],
    }]);
    expect(result.map((entry) => entry.topic)).toEqual(["Inventory", "Revenue"]);
    expect(result[1].mastery).toBe(0.75);
  });
});
