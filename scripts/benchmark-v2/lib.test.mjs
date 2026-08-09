import { describe, expect, it } from "vitest";
import {
  confidenceInterval95,
  mean,
  sampleStandardDeviation,
  validateExam,
  validateRun,
} from "./lib.mjs";

const exam = {
  title: "Test",
  questions: [
    { number: 1, question: "Question", solution: "Solution" },
  ],
};

describe("Benchmark 002 harness", () => {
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

  it("calculates aggregate uncertainty", () => {
    expect(mean([80, 90, 100])).toBe(90);
    expect(sampleStandardDeviation([80, 90, 100])).toBe(10);
    const interval = confidenceInterval95([80, 90, 100]);
    expect(interval?.low).toBeCloseTo(78.6839347, 6);
    expect(interval?.high).toBeCloseTo(101.3160653, 6);
  });
});
