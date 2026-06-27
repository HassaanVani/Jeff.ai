import { NextRequest, NextResponse } from "next/server";
import { analyzeDocuments, processFiles, AnalysisResult } from "@/lib/gemini/client";
import { verifyAuthToken } from "@/lib/auth-verify";
import { db } from "@/lib/firebase";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { isStripeConfigured } from "@/lib/stripe";

export const maxDuration = 60; // Allow up to 60 seconds for analysis

interface FileData {
    base64: string;
    mimeType: string;
    name: string;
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

        // Rate limit checks
        const userRef = doc(db!, "users", uid);
        const userSnap = await getDoc(userRef);
        let role = "free";
        let analysisTimestamps: number[] = [];

        if (userSnap.exists()) {
            const data = userSnap.data();
            role = data.role || "free";
            analysisTimestamps = data.analysisTimestamps || [];
        } else {
            await setDoc(userRef, {
                uid,
                role: "free",
                generationsCount: 0,
                analysisTimestamps: [],
            });
        }

        // Clean up timestamps older than 1 hour
        const oneHourAgo = Date.now() - 60 * 60 * 1000;
        const recentTimestamps = analysisTimestamps.filter((t) => t > oneHourAgo);

        // Enforce rate limits (Free: 10/hour, Pro: 50/hour) only if Stripe is configured
        if (isStripeConfigured) {
            const hourlyLimit = role === "pro" ? 50 : 10;
            if (recentTimestamps.length >= hourlyLimit) {
                return NextResponse.json(
                    { error: `Rate limit exceeded. You can perform up to ${hourlyLimit} analyses per hour.` },
                    { status: 429 }
                );
            }
        }

        // Update timestamps array
        recentTimestamps.push(Date.now());
        await updateDoc(userRef, {
            analysisTimestamps: recentTimestamps,
        });

        const body = await request.json();
        const { files, textContext, fastMode } = body as {
            files: FileData[];
            textContext?: string;
            fastMode?: boolean;
        };

        if (!files || files.length === 0) {
            return NextResponse.json(
                { error: "No files provided" },
                { status: 400 }
            );
        }

        // Check for API key
        if (!process.env.GEMINI_API_KEY) {
            return NextResponse.json(
                { error: "Gemini API key not configured" },
                { status: 500 }
            );
        }

        // Process files — extracts text from PDFs, passes images through
        const { parts: fileParts, extractedText } = await processFiles(
            files.map((f) => ({
                base64: f.base64,
                mimeType: f.mimeType,
                name: f.name,
            })),
            fastMode
        );

        // Combine any user-provided text context with extracted PDF text
        const combinedContext = [textContext, extractedText]
            .filter(Boolean)
            .join("\n\n") || undefined;

        // Run analysis
        const analysis: AnalysisResult = await analyzeDocuments(fileParts, combinedContext);

        return NextResponse.json({
            success: true,
            analysis,
            filesProcessed: files.length,
        });
    } catch (error) {
        console.error("Analysis API error:", error);
        return NextResponse.json(
            {
                error: error instanceof Error ? error.message : "Analysis failed",
            },
            { status: 500 }
        );
    }
}

