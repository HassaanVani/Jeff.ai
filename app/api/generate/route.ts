import { NextRequest, NextResponse } from "next/server";
import {
  analyzeDocuments,
  generateExam,
  processFiles,
  type AnalysisResult,
  type ModelExecutionMetadata,
} from "@/lib/gemini/client";
import { verifyAuthToken } from "@/lib/auth-verify";
import { getAdminDb } from "@/lib/firebase-admin";
import { geminiQuotaResponse } from "@/lib/gemini/quota";
import {
  reserveGeneration,
  rollbackGeneration,
  type GenerationReservationKind,
} from "@/lib/billing";
import {
  readJsonObject,
  RequestValidationError,
  validateAnalysis,
  validateExamGuidance,
  validateFiles,
  validateGenerateOptions,
} from "@/lib/request-validation";

export const maxDuration = 300;
const QUICK_ANALYSIS_BUDGET_MS = 35_000;

export async function POST(request: NextRequest) {
  // Reserve time for quota rollback and a JSON response before App Hosting's
  // hard limit would replace the route response with an HTML timeout page.
  const modelDeadline = Date.now() + 240_000;
  let reservedUid: string | null = null;
  let reservationKind: GenerationReservationKind | null = null;
  try {
    const authUser = await verifyAuthToken(request);
    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await readJsonObject(request);
    const files = validateFiles(body.files);
    const options = validateGenerateOptions(body.options);
    const guidance = validateExamGuidance(body.guidance);
    if (body.fastMode !== undefined && typeof body.fastMode !== "boolean") {
      throw new RequestValidationError("fastMode must be a boolean");
    }
    if (body.skipAnalysis !== undefined && typeof body.skipAnalysis !== "boolean") {
      throw new RequestValidationError("skipAnalysis must be a boolean");
    }
    let analysis: AnalysisResult | undefined = body.analysis === undefined
      ? undefined
      : validateAnalysis(body.analysis);
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "AI service is not configured" }, { status: 503 });
    }

    if (!authUser.isLocalDevelopment) {
      const db = getAdminDb();
      const userRef = db.collection("users").doc(authUser.uid);
      await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(userRef);
        const data = snapshot.data();
        const role = typeof data?.role === "string" ? data.role : "free";
        const reservation = reserveGeneration({ ...data, role, email: authUser.email });
        if (!reservation) {
          throw new RequestValidationError(
            "This account has used its two free exam generations.",
            403
          );
        }
        reservationKind = reservation.kind;
        transaction.set(userRef, {
          uid: authUser.uid,
          email: authUser.email || data?.email || "",
          role,
          ...reservation.updates,
        }, { merge: true });
      });
      reservedUid = authUser.uid;
    }

    const { parts, extractedText } = await processFiles(files, body.fastMode === true);
    if (body.skipAnalysis === true || !analysis) {
      try {
        analysis = await analyzeDocuments(
          parts,
          body.fastMode === true ? undefined : extractedText || undefined,
          guidance,
          undefined,
          Math.min(modelDeadline, Date.now() + QUICK_ANALYSIS_BUDGET_MS)
        );
      } catch (analysisError) {
        console.warn("Continuing exam generation without a separate analysis", {
          errorType: analysisError instanceof Error ? analysisError.name : typeof analysisError,
        });
        analysis = {
          topics: [{ topic: "Course material", percentage: 100, subtopics: [] }],
          styleObservations: ["Match the style of input materials"],
          questionStyle: {
            questionTypes: [{ type: "mixed", frequency: 100 }],
            prefersSituational: true,
            formatNotes: [],
            commonPatterns: [],
          },
          instructorTendencies: [],
          difficultyLevel: "intermediate",
          recommendations: [],
          detectedQuestionCount: guidance.exactQuestionCount,
        };
      }
    }

    const modelExecutions: ModelExecutionMetadata[] = [];
    const { exam, validation, blueprint, trace } = await generateExam(
      parts,
      analysis,
      options,
      guidance,
      (metadata) => { modelExecutions.push(metadata); },
      extractedText,
      modelDeadline
    );
    return NextResponse.json({
      success: true,
      exam,
      validation,
      analysis,
      blueprint,
      trace,
      modelExecution: modelExecutions.at(-1),
      modelExecutions,
    });
  } catch (error) {
    // A failed AI attempt should not consume a generation credit. The atomic
    // reservation above still prevents concurrent requests from bypassing quota.
    if (reservedUid) {
      try {
        const db = getAdminDb();
        const ref = db.collection("users").doc(reservedUid);
        await db.runTransaction(async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!reservationKind) return;
          transaction.update(ref, rollbackGeneration(snapshot.data() || {}, reservationKind));
        });
      } catch (rollbackError) {
        console.error("Generation quota rollback failed:", rollbackError);
      }
    }
    if (error instanceof RequestValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Generation API error:", error);
    const quotaResponse = geminiQuotaResponse(error);
    if (quotaResponse) {
      return NextResponse.json({ error: quotaResponse.error }, { status: quotaResponse.status });
    }
    if (error instanceof Error && /timed out|timeout/i.test(error.message)) {
      return NextResponse.json(
        { error: "Exam generation timed out while the AI service was busy. Please try again." },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { error: "Exam generation could not be completed. Please try again." },
      { status: 502 }
    );
  }
}
