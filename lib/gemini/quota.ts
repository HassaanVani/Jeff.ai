export type GeminiQuotaKind = "daily" | "temporary";

export function getGeminiQuotaKind(error: unknown): GeminiQuotaKind | null {
  const message = error instanceof Error ? error.message : String(error);
  if (!/\b429\b|RESOURCE_EXHAUSTED/i.test(message)) return null;
  if (!/generativelanguage\.googleapis\.com|GenerateRequestsPer|GenerateContentInputTokensPerModel|Gemini API/i.test(message)) {
    return null;
  }
  if (/GenerateRequestsPerDay|GenerateContentInputTokensPerModelPerDay|requests per day|daily quota/i.test(message)) {
    return "daily";
  }
  return "temporary";
}

export function geminiQuotaResponse(error: unknown): { error: string; status: 429 } | null {
  const kind = getGeminiQuotaKind(error);
  if (!kind) return null;
  return {
    error: kind === "daily"
      ? "The AI service's daily quota is exhausted. Please try again after the quota resets."
      : "The AI service is rate-limiting requests right now. Please try again shortly.",
    status: 429,
  };
}
