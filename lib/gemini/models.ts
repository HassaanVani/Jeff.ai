import { ThinkingLevel } from "@google/genai";

export const DEFAULT_MODEL_HIERARCHY = [
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
] as const;

export function getModelHierarchy(): string[] {
  const configured = process.env.GEMINI_MODELS?.split(",")
    .map((model) => model.trim())
    .filter(Boolean);
  return [...new Set(configured?.length ? configured : DEFAULT_MODEL_HIERARCHY)];
}

// LOW works across the entire hierarchy. In particular, Gemini 3.7 and 3.8
// reject MINIMAL, which was the former default for analysis and generation.
export const DEFAULT_THINKING_LEVEL = ThinkingLevel.LOW;

export class ModelRunner {
  private index = 0;

  constructor(private readonly models: readonly string[]) {
    if (models.length === 0) throw new Error("No Gemini models are configured");
  }

  get hasModel(): boolean {
    return this.index < this.models.length;
  }

  advance(): void {
    this.index += 1;
  }

  async run<T>(operation: (model: string) => Promise<T>): Promise<T> {
    let lastError: unknown;
    while (this.hasModel) {
      const model = this.models[this.index];
      try {
        return await operation(model);
      } catch (error) {
        lastError = error;
        console.error(`Gemini model ${model} failed:`, error instanceof Error ? error.message : String(error));
        this.advance();
      }
    }
    throw lastError;
  }
}
