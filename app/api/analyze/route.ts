import { NextRequest, NextResponse } from "next/server";
import { analyzeDocuments, processFiles, AnalysisResult } from "@/lib/gemini/client";

export const maxDuration = 60; // Allow up to 60 seconds for analysis

interface FileData {
    base64: string;
    mimeType: string;
    name: string;
}

export async function POST(request: NextRequest) {
    try {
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

