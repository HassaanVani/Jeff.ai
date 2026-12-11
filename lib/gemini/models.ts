import { ThinkingLevel } from "@google/genai";

// LOW works across the entire hierarchy, including Hydrogen and 3.8 Flash.
export const DEFAULT_THINKING_LEVEL = ThinkingLevel.LOW;

export class ModelDeadlineError extends Error {
  constructor() {
    super("AI generation timed out before a model completed.");
  }
}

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
        if (error instanceof ModelDeadlineError) throw error;
        lastError = error;
        console.error(`Gemini model ${model} failed:`, error instanceof Error ? error.message : String(error));
        this.advance();
      }
    }
    throw lastError;
  }
}
