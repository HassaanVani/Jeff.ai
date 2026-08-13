import { describe, expect, it } from "vitest";
import {
  confidenceInterval95,
  familyBalancedMean,
  isGradeSubmissionFilename,
  mean,
  sampleStandardDeviation,
  validateExam,
  validateGradeSubmission,
  validateRun,
} from "./lib.mjs";

const exam = {
  title: "Test",
  questions: [
    { number: 1, question: "Question", solution: "Solution" },
  ],
};

describe("Benchmark 002 harness", () => {
  it("discovers grade submissions without treating metadata as a grader", () => {
    expect(isGradeSubmissionFilename("grade-human-pilot-001.json")).toBe(true);
    expect(isGradeSubmissionFilename("grade-independent-gemini.metadata.json")).toBe(false);
    expect(isGradeSubmissionFilename("grade-template.json")).toBe(false);
  });

  it("validates complete, reproducible run metadata", () => {
    const result = validateRun({
      benchmarkVersion: 2,
      runId: "run-1",
      datasetId: "dataset-1",
      track: "product-default",
      candidate: "jeff",
      repeat: 1,
      startedAt: "2026-08-09T00:00:00.000Z",
      completedAt: "2026-08-09T00:01:00.000Z",
      model: { provider: "google", id: "model", settings: { thinking: "minimal" }, identityVerified: true },
      input: { sha256: "abc" },
      exam,
    }, { requireVerifiedModel: true });
    expect(result).toEqual({ valid: true, issues: [] });
  });

  it("rejects malformed exams and unidentified models", () => {
    expect(validateExam({ questions: [{ number: 1 }, { number: 1 }] }).valid).toBe(false);
    expect(validateRun({ exam }).issues).toContain("Model identity is not recorded");
  });

  it("rejects unverified model identity", () => {
    const result = validateRun({
      benchmarkVersion: 2,
      runId: "run-1",
      datasetId: "dataset-1",
      track: "product-default",
      candidate: "jeff",
      repeat: 1,
      startedAt: "2026-08-09T00:00:00.000Z",
      completedAt: "2026-08-09T00:01:00.000Z",
      model: { provider: "google", id: "configured-model", settings: {} },
      input: { sha256: "abc" },
      exam,
    }, { requireVerifiedModel: true });
    expect(result.issues).toContain("Exact model identity is not verified");
  });

  it("retains failed attempts without requiring completed model attestation", () => {
    const result = validateRun({
      benchmarkVersion: 2,
      runId: "run-failed",
      datasetId: "dataset-1",
      track: "product-default",
      candidate: "jeff",
      repeat: 1,
      startedAt: "2026-08-09T00:00:00.000Z",
      completedAt: "2026-08-09T00:01:00.000Z",
      model: { provider: "google", id: "configured-model", settings: {} },
      input: { sha256: "abc" },
      failure: { message: "Compiler rejected the draft" },
    }, { requireVerifiedModel: true });
    expect(result).toEqual({ valid: true, issues: [] });
  });

  it("calculates aggregate uncertainty", () => {
    expect(mean([80, 90, 100])).toBe(90);
    expect(sampleStandardDeviation([80, 90, 100])).toBe(10);
    const interval = confidenceInterval95([80, 90, 100]);
    expect(interval?.low).toBeCloseTo(78.6839347, 6);
    expect(interval?.high).toBeCloseTo(101.3160653, 6);
  });

  it("balances aggregate scores by grader family", () => {
    expect(familyBalancedMean([
      { family: "gpt", value: 60 },
      { family: "gpt", value: 80 },
      { family: "gemini", value: 90 },
    ])).toBe(80);
  });

  it("validates a complete blinded grade submission", () => {
    const rubric = { criteria: [{ id: "fit", maxPoints: 10 }] };
    const batch = { benchmarkVersion: 2, batchId: "batch-1", candidates: [{ label: "Alder" }] };
    const result = validateGradeSubmission({
      benchmarkVersion: 2,
      batchId: "batch-1",
      grader: { id: "grader-1", family: "human", independent: true },
      identityKeySeen: false,
      grades: [{ label: "Alder", criteria: { fit: 8 }, rationales: { fit: "Matches the target format." } }],
    }, batch, rubric);
    expect(result).toEqual({ valid: true, issues: [] });
  });

  it("rejects incomplete, unblinded grade submissions", () => {
    const rubric = { criteria: [{ id: "fit", maxPoints: 10 }] };
    const batch = { benchmarkVersion: 2, batchId: "batch-1", candidates: [{ label: "Alder" }] };
    const result = validateGradeSubmission({
      benchmarkVersion: 2,
      batchId: "batch-1",
      grader: { id: "replace-me", family: "replace-me", independent: false },
      identityKeySeen: true,
      grades: [{ label: "Alder", criteria: { fit: 11 }, rationales: { fit: "" } }],
    }, batch, rubric);
    expect(result.valid).toBe(false);
    expect(result.issues).toContain("Grader must not see the identity key");
    expect(result.issues).toContain("Alder: fit must be between 0 and 10");
  });
});
