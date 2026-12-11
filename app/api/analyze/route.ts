import { NextRequest, NextResponse } from "next/server";
import { analyzeDocuments, processFiles, type ModelExecutionMetadata } from "@/lib/gemini/client";
import { verifyAuthToken } from "@/lib/auth-verify";
import { getAdminDb } from "@/lib/firebase-admin";
import { geminiQuotaResponse } from "@/lib/gemini/quota";
import { isBillingEnabled } from "@/lib/stripe";
import {
  readJsonObject,
  RequestValidationError,
  validateExamGuidance,
  validateFiles,
} from "@/lib/request-validation";

export const maxDuration = 120;

export async function POST(request: NextRequest) {
  const modelDeadline = Date.now() + 100_000;
  try {
    const authUser = await verifyAuthToken(request);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await readJsonObject(request);
    const files = validateFiles(body.files);
    const guidance = validateExamGuidance(body.guidance);
    if (body.fastMode !== undefined && typeof body.fastMode !== "boolean") {
      throw new RequestValidationError("fastMode must be a boolean");
    }
    if (body.textContext !== undefined &&
      (typeof body.textContext !== "string" || body.textContext.length > 50_000)) {
      throw new RequestValidationError("textContext must be a string of at most 50,000 characters");
    }
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "AI service is not configured" }, { status: 503 });
    }

    if (!authUser.isLocalDevelopment) {
      const userRef = getAdminDb().collection("users").doc(authUser.uid);
      await getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(userRef);
        const data = snapshot.data();
        const role = typeof data?.role === "string" ? data.role : "free";
        const timestamps = Array.isArray(data?.analysisTimestamps)
          ? data.analysisTimestamps.filter((value): value is number => typeof value === "number")
          : [];
        const oneHourAgo = Date.now() - 60 * 60 * 1000;
        const recentTimestamps = timestamps.filter((timestamp) => timestamp > oneHourAgo);
        const hourlyLimit = role === "pro" || role === "member" ? 50 : 10;
        if (isBillingEnabled && recentTimestamps.length >= hourlyLimit) {
          throw new RequestValidationError(
            `Rate limit exceeded. Try again after an hour (limit: ${hourlyLimit}).`,
            429
          );
        }
        transaction.set(userRef, {
          uid: authUser.uid,
          email: authUser.email || data?.email || "",
          role,
          generationsCount: typeof data?.generationsCount === "number" ? data.generationsCount : 0,
          analysisTimestamps: [...recentTimestamps, Date.now()],
        }, { merge: true });
      });
    }

    const { parts, extractedText } = await processFiles(files, body.fastMode === true);
    const combinedContext = [body.textContext, body.fastMode === true ? undefined : extractedText]
      .filter(Boolean).join("\n\n") || undefined;
    let modelExecution: ModelExecutionMetadata | undefined;
    const analysis = await analyzeDocuments(
      parts,
      combinedContext,
      guidance,
      (metadata) => { modelExecution = metadata; },
      modelDeadline
    );

    return NextResponse.json({ success: true, analysis, filesProcessed: files.length, modelExecution });
  } catch (error) {
    if (error instanceof RequestValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Analysis API error:", error);
    const quotaResponse = geminiQuotaResponse(error);
    if (quotaResponse) {
      return NextResponse.json({ error: quotaResponse.error }, { status: quotaResponse.status });
    }
    if (error instanceof Error && /timed out|timeout/i.test(error.message)) {
      return NextResponse.json(
        { error: "Analysis timed out while the AI service was busy. Please try again." },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { error: "Analysis could not be completed. Please try again." },
      { status: 502 }
    );
  }
}
