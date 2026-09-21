import { ThinkingLevel } from "@google/genai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MODEL_HIERARCHY, DEFAULT_THINKING_LEVEL, getModelHierarchy, ModelRunner } from "./models";

afterEach(() => vi.unstubAllEnvs());

describe("Gemini model hierarchy", () => {
  it("uses the requested five-model free-tier order", () => {
    vi.stubEnv("GEMINI_MODELS", "");
    expect(getModelHierarchy()).toEqual([
      "gemini-3.8-flash",
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
    ]);
    expect(DEFAULT_MODEL_HIERARCHY).toHaveLength(5);
    expect(DEFAULT_THINKING_LEVEL).toBe(ThinkingLevel.LOW);
  });

  it("honors an ordered override and removes duplicates", () => {
    vi.stubEnv("GEMINI_MODELS", " gemini-3.8-flash, gemini-3.5-flash-lite, gemini-3.8-flash ");
    expect(getModelHierarchy()).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
  });

  it("falls through in order, then stays on the successful model", async () => {
    const runner = new ModelRunner(DEFAULT_MODEL_HIERARCHY);
    const attempts: string[] = [];
    const operation = async (model: string) => {
      attempts.push(model);
      if (model !== "gemini-3.6-flash") throw new Error("quota exhausted");
      return model;
    };

    expect(await runner.run(operation)).toBe("gemini-3.6-flash");
    expect(await runner.run(operation)).toBe("gemini-3.6-flash");
    expect(attempts).toEqual([
      "gemini-3.8-flash",
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.6-flash",
    ]);
  });

  it("throws the last provider error after all models fail", async () => {
    const runner = new ModelRunner(["first", "second"]);
    const lastError = new Error("second model quota exhausted");
    await expect(runner.run(async (model) => {
      throw model === "second" ? lastError : new Error("first model quota exhausted");
    })).rejects.toBe(lastError);
    expect(runner.hasModel).toBe(false);
  });
});
