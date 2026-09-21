import { describe, expect, it } from "vitest";
import {
  readJsonObject,
  RequestValidationError,
  validateExamGuidance,
  validateFiles,
  validateGenerateOptions,
} from "./request-validation";
import { MAX_JSON_BODY_BYTES, MAX_UPLOAD_FILES } from "./upload-limits";

const pdfData = Buffer.from("%PDF-1.7\n%%EOF").toString("base64");

describe("request validation", () => {
  it("accepts a PDF whose content matches its declared type", () => {
    const files = validateFiles([{ name: "exam.pdf", mimeType: "application/pdf", base64: pdfData }]);
    expect(files).toHaveLength(1);
    expect(files[0].name).toBe("exam.pdf");
    expect(files[0].role).toBe("auto");
  });

  it("rejects spoofed file types", () => {
    expect(() => validateFiles([
      { name: "not-an-image.png", mimeType: "image/png", base64: pdfData },
    ])).toThrow(RequestValidationError);
  });

  it("accepts known document roles and rejects unknown roles", () => {
    expect(validateFiles([{ name: "exam.pdf", mimeType: "application/pdf", base64: pdfData, role: "past-exam" }])[0].role)
      .toBe("past-exam");
    expect(() => validateFiles([{ name: "exam.pdf", mimeType: "application/pdf", base64: pdfData, role: "magic" }]))
      .toThrow(/role/);
  });

  it("rejects too many files", () => {
    const files = Array.from({ length: MAX_UPLOAD_FILES + 1 }, (_, index) => ({
      name: `${index}.pdf`,
      mimeType: "application/pdf",
      base64: pdfData,
    }));
    expect(() => validateFiles(files)).toThrow(/maximum/i);
  });

  it("bounds generation options", () => {
    expect(validateGenerateOptions({ numQuestions: 12 })).toEqual({
      numQuestions: 12,
      examTitle: undefined,
      timeLimit: undefined,
      totalPoints: undefined,
      verifySolutions: undefined,
      harderThanExpected: undefined,
    });
    expect(validateGenerateOptions({ numQuestions: 1 })?.numQuestions).toBe(1);
    expect(() => validateGenerateOptions({ numQuestions: -1 })).toThrow(/between 1 and 30/);
    expect(() => validateGenerateOptions({ numQuestions: 31 })).toThrow(/between 1 and 30/);
    expect(validateGenerateOptions({ totalPoints: 85, verifySolutions: true })).toMatchObject({
      totalPoints: 85,
      verifySolutions: true,
    });
    expect(validateGenerateOptions({ harderThanExpected: true })?.harderThanExpected).toBe(true);
    expect(() => validateGenerateOptions({ harderThanExpected: "yes" })).toThrow(/must be a boolean/);
  });

  it("accepts structured exam guidance", () => {
    expect(validateExamGuidance({
      exactQuestionCount: 12,
      topicStructure: "mixed-topics",
      everyQuestionMultiStep: true,
      additionalInstructions: "Use the professor's usual short scenarios.",
    })).toEqual({
      exactQuestionCount: 12,
      topicStructure: "mixed-topics",
      everyQuestionMultiStep: true,
      additionalInstructions: "Use the professor's usual short scenarios.",
    });
  });

  it("rejects invalid or oversized exam guidance", () => {
    expect(() => validateExamGuidance({ exactQuestionCount: 31 })).toThrow(/between 1 and 30/);
    expect(() => validateExamGuidance({ topicStructure: "random" })).toThrow(/topicStructure/);
    expect(() => validateExamGuidance({ additionalInstructions: "x".repeat(1_001) })).toThrow(/1 and 1000/);
  });

  it("rejects oversized bodies before parsing JSON", async () => {
    const request = new Request("https://example.test", {
      method: "POST",
      headers: { "content-length": String(MAX_JSON_BODY_BYTES + 1) },
      body: "{}",
    });
    await expect(readJsonObject(request)).rejects.toMatchObject({ status: 413 });
  });
});
