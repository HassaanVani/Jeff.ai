import { NextRequest, NextResponse } from "next/server";
import { generateExam, analyzeDocuments, processFiles, AnalysisResult, GeneratedExam } from "@/lib/gemini/client";
import { verifyAuthToken } from "@/lib/auth-verify";
import { db } from "@/lib/firebase";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { isStripeConfigured } from "@/lib/stripe";

export const maxDuration = 300; // 5 minutes for generation

interface FileData {
    base64: string;
    mimeType: string;
    name: string;
}

interface GenerateRequest {
    files: FileData[];
    analysis?: AnalysisResult;
    skipAnalysis?: boolean;
    fastMode?: boolean;
    options?: {
        numQuestions?: number;
        examTitle?: string;
        timeLimit?: string;
    };
}

export async function POST(request: NextRequest) {
    try {
        const uid = await verifyAuthToken(request);
        if (!uid) {
            return NextResponse.json(
                { error: "Unauthorized: Invalid or missing authentication token" },
                { status: 401 }
            );
        }

        // Fetch or create user record to enforce quotas
        const userRef = doc(db!, "users", uid);
        const userSnap = await getDoc(userRef);
        let role = "free";
        let generationsCount = 0;

        if (userSnap.exists()) {
            const data = userSnap.data();
            role = data.role || "free";
            generationsCount = data.generationsCount || 0;
        } else {
            await setDoc(userRef, {
                uid,
                role: "free",
                generationsCount: 0,
            });
        }

        // Enforce Quota Limits only if Stripe is configured
        if (isStripeConfigured && role === "free" && generationsCount >= 2) {
            return NextResponse.json(
                { error: "Free limit reached. Upgrade to Pro for unlimited forecasting." },
                { status: 403 }
            );
        }

        const body: GenerateRequest = await request.json();
        const { files, options, skipAnalysis, fastMode } = body;
        let { analysis } = body;

        if (!files || files.length === 0) {
            return NextResponse.json(
                { error: "No files provided" },
                { status: 400 }
            );
        }

        if (!process.env.GEMINI_API_KEY) {
            return NextResponse.json(
                { error: "Gemini API key not configured" },
                { status: 500 }
            );
        }

        // Process files — extracts text from PDFs, passes images through
        const { parts: fileParts } = await processFiles(
            files.map((f) => ({
                base64: f.base64,
                mimeType: f.mimeType,
                name: f.name,
            })),
            fastMode
        );

        // If skipping analysis, do a quick one internally
        if (skipAnalysis || !analysis) {
            try {
                analysis = await analyzeDocuments(fileParts);
            } catch {
                // Use minimal defaults if analysis fails
                analysis = {
                    topics: [{ topic: "General", percentage: 100, subtopics: [] }],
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
                };
            }
        }

        const { exam, validation } = await generateExam(fileParts, analysis, options);

        // Increment generationsCount
        await updateDoc(userRef, {
            generationsCount: generationsCount + 1,
        });

        return NextResponse.json({
            success: true,
            exam,
            validation,
            analysis,
        });
    } catch (error) {
        console.error("Generation API error:", error);
        return NextResponse.json(
            {
                error: error instanceof Error ? error.message : "Generation failed",
            },
            { status: 500 }
        );
    }
}

