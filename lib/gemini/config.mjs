export const DEFAULT_MODEL_HIERARCHY = Object.freeze([
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
]);

export function getModelHierarchy() {
  const configured = process.env.GEMINI_MODELS?.split(",")
    .map((model) => model.trim())
    .filter(Boolean);
  return [...new Set(configured?.length ? configured : DEFAULT_MODEL_HIERARCHY)];
}

const stableModels = new Set([
  ...DEFAULT_MODEL_HIERARCHY,
  "gemini-4-neon",
  "gemini-4-carbon",
]);

/** @param {string} model */
export function getGeminiApiVersion(model) {
  // Custom preview models and aliases can still require v1beta.
  return stableModels.has(model.replace(/^models\//, "")) ? "v1" : "v1beta";
}

/** @param {string} model @param {number} temperature */
export function getGeminiSamplingConfig(model, temperature) {
  return /^(models\/)?gemini-4-/.test(model) ? {} : { temperature };
}
