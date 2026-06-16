import { NextRequest, NextResponse } from "next/server";
import { generateExam, analyzeDocuments, processFiles, AnalysisResult, GeneratedExam } from "@/lib/gemini/client";
import fs from "fs";
import path from "path";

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
        customExamType?: "physics2-spec" | "physics2-general";
    };
}

export async function POST(request: NextRequest) {
    try {
        const body: GenerateRequest = await request.json();
        const { files, options, skipAnalysis, fastMode } = body;
        let { analysis } = body;

        const hasFiles = files && files.length > 0;
        const isCustomPhysics = !!options?.customExamType;

        if (!hasFiles && !isCustomPhysics) {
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
        let finalFiles = files || [];
        
        // If it is custom physics and no files were uploaded, load files from Physics_2_final/
        if (!hasFiles && isCustomPhysics) {
            try {
                const dirPath = path.join(process.cwd(), "Physics_2_final");
                if (fs.existsSync(dirPath)) {
                    const filesInDir = fs.readdirSync(dirPath).filter(f => f.toLowerCase().endsWith(".pdf"));
                    finalFiles = filesInDir.map(fileName => {
                        const filePath = path.join(dirPath, fileName);
                        const buffer = fs.readFileSync(filePath);
                        return {
                            base64: buffer.toString("base64"),
                            mimeType: "application/pdf",
                            name: fileName
                        };
                    });
                }
            } catch (err) {
                console.error("Failed to read local Physics_2_final files:", err);
            }
        }

        const { parts: fileParts, extractedText } = await processFiles(
            finalFiles.map((f) => ({
                base64: f.base64,
                mimeType: f.mimeType,
                name: f.name,
            })),
            fastMode
        );

        // If skipping analysis, do a quick one internally
        if (skipAnalysis || !analysis) {
            try {
                analysis = await analyzeDocuments(fileParts, extractedText || undefined);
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

