import { describe, expect, it } from "vitest";
import { clampQuestionCount } from "./exam-guidance";

describe("question count sanity checks", () => {
  it("keeps question counts within the supported range", () => {
    expect(clampQuestionCount(-20)).toBe(1);
    expect(clampQuestionCount(0)).toBe(1);
    expect(clampQuestionCount(12.6)).toBe(13);
    expect(clampQuestionCount(500)).toBe(30);
  });

  it("uses the normal default for non-numeric values", () => {
    expect(clampQuestionCount(Number.NaN)).toBe(10);
    expect(clampQuestionCount(Number.POSITIVE_INFINITY)).toBe(10);
  });
});
