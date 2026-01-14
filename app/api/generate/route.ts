import { NextRequest, NextResponse } from "next/server";
import { generateExam, processFiles, AnalysisResult, GeneratedExam } from "@/lib/gemini/client";

export const maxDuration = 120; // Allow up to 2 minutes for generation

interface FileData {
    base64: string;
    mimeType: string;
    name: string;
}

interface GenerateRequest {
    files: FileData[];
    analysis: AnalysisResult;
    options?: {
        numQuestions?: number;
        examTitle?: string;
        timeLimit?: string;
    };
}

export async function POST(request: NextRequest) {
    try {
        const body: GenerateRequest = await request.json();
        const { files, analysis, options } = body;

        if (!files || files.length === 0) {
            return NextResponse.json(
                { error: "No files provided" },
                { status: 400 }
            );
        }

        if (!analysis) {
            return NextResponse.json(
                { error: "Analysis data required" },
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

        // Convert files to Gemini format
        const fileParts = processFiles(
            files.map((f) => ({
                base64: f.base64,
                mimeType: f.mimeType,
            }))
        );

        // Generate exam
        const exam: GeneratedExam = await generateExam(fileParts, analysis, options);

        return NextResponse.json({
            success: true,
            exam,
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
