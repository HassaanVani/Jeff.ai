import { ThinkingLevel, type GoogleGenAIOptions } from "@google/genai";
import { afterEach, describe, expect, it, vi } from "vitest";

const { generateContent, initializeClient } = vi.hoisted(() => ({
  generateContent: vi.fn(),
  initializeClient: vi.fn(),
}));

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class {
      constructor(options: GoogleGenAIOptions) { initializeClient(options); }
      models = { generateContent };
    },
  };
});

vi.mock("../pdf", () => ({ extractTextFromPDF: vi.fn() }));

import { analyzeDocuments } from "./client";

afterEach(() => {
  generateContent.mockReset();
  initializeClient.mockReset();
  vi.unstubAllEnvs();
});

describe("Gemini analysis routing", () => {
  it("tries Hydrogen and the Flash fallbacks on v1 using LOW thinking", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODELS", "");
    generateContent.mockRejectedValue(new Error("INVALID_ARGUMENT"));

    await expect(analyzeDocuments([])).rejects.toThrow("INVALID_ARGUMENT");
    expect(generateContent.mock.calls.map(([request]) => request.model)).toEqual([
      "gemini-4-hydrogen",
      "gemini-3.8-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
    ]);
    expect(initializeClient.mock.calls.map(([options]) => options.apiVersion)).toEqual([
      "v1", "v1", "v1", "v1", "v1",
    ]);
    expect(generateContent.mock.calls[0][0].config).not.toHaveProperty("temperature");
    expect(generateContent.mock.calls[1][0].config.temperature).toBe(0.2);
    for (const [request] of generateContent.mock.calls) {
      expect(request.config.thinkingConfig.thinkingLevel).toBe(ThinkingLevel.LOW);
      expect(request.config.httpOptions.timeout).toBeGreaterThan(0);
      expect(request.config.httpOptions.timeout).toBeLessThanOrEqual(45_000);
    }
  });

  it("keeps custom preview models on v1beta", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODELS", "gemini-3.1-pro-preview");
    generateContent.mockRejectedValue(new Error("INVALID_ARGUMENT"));

    await expect(analyzeDocuments([])).rejects.toThrow("INVALID_ARGUMENT");
    expect(initializeClient).toHaveBeenCalledWith({ apiKey: "test-key", apiVersion: "v1beta" });
  });
});
