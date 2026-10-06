import { ThinkingLevel } from "@google/genai";
import { afterEach, describe, expect, it, vi } from "vitest";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = { generateContent };
    },
  };
});

vi.mock("../pdf", () => ({ extractTextFromPDF: vi.fn() }));

import { analyzeDocuments } from "./client";

afterEach(() => {
  generateContent.mockReset();
  vi.unstubAllEnvs();
});

describe("Gemini analysis routing", () => {
  it("tries all five models in order using LOW thinking", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODELS", "");
    generateContent.mockRejectedValue(new Error("INVALID_ARGUMENT"));

    await expect(analyzeDocuments([])).rejects.toThrow("INVALID_ARGUMENT");
    expect(generateContent.mock.calls.map(([request]) => request.model)).toEqual([
      "gemini-3.8-flash",
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
    ]);
    for (const [request] of generateContent.mock.calls) {
      expect(request.config.thinkingConfig.thinkingLevel).toBe(ThinkingLevel.LOW);
      expect(request.config.httpOptions.timeout).toBeGreaterThan(0);
      expect(request.config.httpOptions.timeout).toBeLessThanOrEqual(45_000);
    }
  });
});
