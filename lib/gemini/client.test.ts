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

import { analyzeDocuments, generateExam, type AnalysisResult, type GeneratedExam } from "./client";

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

describe("Gemini exam generation recovery", () => {
  const analysis: AnalysisResult = {
    topics: [{ topic: "Kinematics", percentage: 100, subtopics: [] }],
    styleObservations: [],
    questionStyle: {
      questionTypes: [{ type: "calculation", frequency: 100 }],
      prefersSituational: true,
      formatNotes: [],
      commonPatterns: [],
    },
    instructorTendencies: [],
    difficultyLevel: "intermediate",
    recommendations: [],
  };
  const question = {
    number: 1,
    points: 10,
    type: "calculation" as const,
    question: "Find the speed of a cart that travels 6 m in 2 s.",
    solution: "Divide 6 m by 2 s to get 3 m/s.",
    rationalization: "Apply the definition of average speed.",
    relatedTopics: ["Kinematics"],
  };
  const draft: GeneratedExam = {
    title: "Kinematics Practice",
    instructions: "Show your work.",
    totalPoints: 10,
    timeLimit: "1 hour",
    questions: [question],
  };
  const response = (value: unknown) => ({ text: JSON.stringify(value) });
  const modelsUsed = () => generateContent.mock.calls.map(([request]) => request.model);
  const setup = (models = "gemini-4-hydrogen,gemini-3.8-flash") => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("GEMINI_MODELS", models);
  };

  it("keeps a structurally valid exam when the verification provider is unavailable", async () => {
    setup();
    generateContent.mockResolvedValueOnce(response(draft));
    generateContent.mockRejectedValueOnce(new Error("503 overloaded"));

    const result = await generateExam([], analysis, { numQuestions: 1 });

    expect(result.validation.valid).toBe(true);
    expect(result.exam).toMatchObject({ totalPoints: 100, timeLimit: "60 minutes", unverifiedQuestionNumbers: [1] });
    expect(result.exam.questions[0].points).toBe(100);
    expect(result.trace.verification).toEqual([]);
    expect(modelsUsed()).toEqual(["gemini-4-hydrogen", "gemini-4-hydrogen"]);
  });

  it("falls back once from truncated output and uses the next model", async () => {
    setup();
    generateContent.mockResolvedValueOnce({ text: '{"title":', candidates: [{ finishReason: "MAX_TOKENS" }] });
    generateContent.mockResolvedValueOnce(response(draft));

    const result = await generateExam([], analysis, { numQuestions: 1, verifySolutions: false });

    expect(result.validation.valid).toBe(true);
    expect(modelsUsed()).toEqual(["gemini-4-hydrogen", "gemini-3.8-flash"]);
    expect(generateContent.mock.calls[0][0].config.httpOptions.retryOptions.attempts).toBe(1);
  });

  it("labels omitted verification while leaving checked questions verified", async () => {
    setup();
    generateContent.mockResolvedValueOnce(response({
      ...draft,
      questions: [question, { ...question, number: 2, question: "Find the speed of a cyclist who covers 9 m in 3 s." }],
    }));
    generateContent.mockResolvedValueOnce(response({ results: [
      { questionNumber: 1, status: "verified", independentAnswer: "3 m/s", issues: [] },
    ] }));

    const result = await generateExam([], analysis, { numQuestions: 2 });

    expect(result.exam.unverifiedQuestionNumbers).toEqual([2]);
    expect(result.trace.verification.map((item) => item.questionNumber)).toEqual([1]);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("repairs and rechecks a question the verifier found unverifiable", async () => {
    setup();
    generateContent.mockResolvedValueOnce(response(draft));
    generateContent.mockResolvedValueOnce(response({ results: [
      { questionNumber: 1, status: "unverifiable", independentAnswer: "", issues: [{ type: "ambiguity", description: "Specify average speed." }] },
    ] }));
    const repaired = { ...question, question: "Calculate the average speed of a cart that travels 6 m in 2 s." };
    generateContent.mockResolvedValueOnce(response({ metadata: draft, questionReplacements: [repaired] }));
    generateContent.mockResolvedValueOnce(response({ results: [
      { questionNumber: 1, status: "verified", independentAnswer: "3 m/s", issues: [] },
    ] }));

    const result = await generateExam([], analysis, { numQuestions: 1 });

    expect(generateContent.mock.calls[2][0].contents[0].parts[0].text).toContain("Specify average speed.");
    expect(result.exam.questions[0].question).toBe(repaired.question);
    expect(result.exam.unverifiedQuestionNumbers).toBeUndefined();
    expect(result.trace.repairAttempts).toBe(1);
  });

  it("rejects a known dispute if rechecking fails", async () => {
    setup("gemini-4-hydrogen");
    generateContent.mockResolvedValueOnce(response(draft));
    generateContent.mockResolvedValueOnce(response({ results: [
      { questionNumber: 1, status: "disputed", independentAnswer: "3 m/s", issues: [{ type: "logic", description: "Work is incomplete." }] },
    ] }));
    generateContent.mockResolvedValueOnce(response({ metadata: draft, questionReplacements: [question] }));
    generateContent.mockRejectedValueOnce(new Error("503 overloaded"));

    await expect(generateExam([], analysis, { numQuestions: 1 })).rejects.toThrow("could not resolve reported solution disputes");
  });
});
