import { describe, expect, it } from "vitest";
import {
  readJsonObject,
  RequestValidationError,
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
  });

  it("rejects spoofed file types", () => {
    expect(() => validateFiles([
      { name: "not-an-image.png", mimeType: "image/png", base64: pdfData },
    ])).toThrow(RequestValidationError);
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
    });
    expect(() => validateGenerateOptions({ numQuestions: 31 })).toThrow(/between 5 and 30/);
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
