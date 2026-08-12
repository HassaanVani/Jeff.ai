import { describe, expect, it } from "vitest";
import {
  buildHumanGradeSubmission,
  isSafeBatchId,
  validateHumanGradeRequest,
  type BenchmarkRubric,
} from "./benchmark-human-grading";

const batch = {
  benchmarkVersion: 3,
  batchId: "pilot-batch-001",
  candidates: [{ label: "Alder" }, { label: "Birch" }],
};

const rubric: BenchmarkRubric = {
  version: "3.0.0",
  maximumScore: 10,
  criteria: [{ id: "fit", label: "Fit", maxPoints: 10, evidence: "Exam" }],
};

const validRequest = {
  batchId: batch.batchId,
  affirmBlind: true,
  grades: ["Alder", "Birch"].map((label) => ({
    label,
    criteria: { fit: 8 },
    rationales: { fit: "Matches the held-out topic distribution." },
  })),
};

describe("human benchmark grading", () => {
  it("accepts safe batch IDs and rejects traversal", () => {
    expect(isSafeBatchId("linear-algebra-exam-3-pilot-001")).toBe(true);
    expect(isSafeBatchId("../private/identity")).toBe(false);
    expect(isSafeBatchId("batch.json")).toBe(false);
  });

  it("validates a complete blind submission", () => {
    expect(validateHumanGradeRequest(validRequest, batch, rubric)).toMatchObject({ valid: true, issues: [] });
  });

  it("rejects out-of-range scores, missing rationales, and a missing affirmation", () => {
    const request = structuredClone(validRequest);
    request.affirmBlind = false;
    request.grades[0].criteria.fit = 11;
    request.grades[1].rationales.fit = "";

    const result = validateHumanGradeRequest(request, batch, rubric);
    expect(result.valid).toBe(false);
    expect(result.issues).toHaveLength(3);
  });

  it("builds a validator-compatible human grade envelope", () => {
    const submission = buildHumanGradeSubmission(validRequest, batch);
    expect(submission).toMatchObject({
      benchmarkVersion: 3,
      batchId: batch.batchId,
      grader: { id: "human-pilot-001", family: "human", independent: true },
      identityKeySeen: false,
    });
  });
});
