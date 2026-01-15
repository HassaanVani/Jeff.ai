import { NextRequest, NextResponse } from "next/server";
import { generateExam, analyzeDocuments, processFiles, AnalysisResult, GeneratedExam } from "@/lib/gemini/client";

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
    options?: {
        numQuestions?: number;
        examTitle?: string;
        timeLimit?: string;
    };
}

export async function POST(request: NextRequest) {
    try {
        const body: GenerateRequest = await request.json();
        const { files, options, skipAnalysis } = body;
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

        const fileParts = processFiles(
            files.map((f) => ({
                base64: f.base64,
                mimeType: f.mimeType,
            }))
        );

        // If skipping analysis, do a quick one internally
        if (skipAnalysis || !analysis) {
            try {
                analysis = await analyzeDocuments(fileParts);
            } catch {
                // Use minimal defaults if analysis fails
                analysis = {
                    topics: [{ topic: "General", percentage: 100, subtopics: [] }],
                    stylePatterns: {
                        questionTypes: [{ type: "mixed", frequency: 100 }],
                        isWordyQuestions: false,
                        isCalculusHeavy: false,
                        significantFigures: null,
                        hasMultipleChoice: true,
                        hasFreeResponse: true,
                        averageQuestionLength: "medium",
                        commonTraps: [],
                    },
                    instructorTendencies: [],
                    difficultyLevel: "intermediate",
                    recommendations: [],
                };
            }
        }

        const exam: GeneratedExam = await generateExam(fileParts, analysis, options);

        return NextResponse.json({
            success: true,
            exam,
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
