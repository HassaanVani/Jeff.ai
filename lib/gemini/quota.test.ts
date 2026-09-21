import { describe, expect, it } from "vitest";
import { geminiQuotaResponse, getGeminiQuotaKind } from "./quota";

describe("Gemini quota errors", () => {
  it("recognizes daily free-tier exhaustion even when Gemini suggests a short retry", () => {
    const error = new Error('Generation failed: {"error":{"code":429,"message":"Quota exceeded for metric: generate_content_free_tier_requests, limit: 20. Please retry in 22s.","status":"RESOURCE_EXHAUSTED","details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}}');

    expect(getGeminiQuotaKind(error)).toBe("daily");
    expect(geminiQuotaResponse(error)).toEqual({
      error: "The AI service's daily quota is exhausted. Please try again after the quota resets.",
      status: 429,
    });
  });

  it("distinguishes temporary throttling from daily exhaustion", () => {
    const error = new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"generativelanguage.googleapis.com request quota","details":[{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel"}]}}');
    expect(getGeminiQuotaKind(error)).toBe("temporary");
    expect(geminiQuotaResponse(error)?.status).toBe(429);
    expect(geminiQuotaResponse(error)?.error).toMatch(/try again shortly/i);
  });

  it("leaves unrelated errors for the usual server error handling", () => {
    expect(getGeminiQuotaKind(new Error("Invalid JSON response"))).toBeNull();
    expect(geminiQuotaResponse(new Error("Invalid JSON response"))).toBeNull();
    expect(getGeminiQuotaKind(new Error("Firestore RESOURCE_EXHAUSTED: 429"))).toBeNull();
  });
});
