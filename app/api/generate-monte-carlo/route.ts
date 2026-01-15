import { NextRequest, NextResponse } from "next/server";
import { generateMonteCarloExam, processFiles } from "@/lib/gemini/client";
import * as fs from "fs";
import * as path from "path";

export const maxDuration = 300;

// Load the 3 embedded practice exams from data folder
function loadEmbeddedExams(): { base64: string; mimeType: string }[] {
    const dataDir = path.join(process.cwd(), "data");

    const examFiles = [
        "b-General Physics 110 Review #1.pdf",
        "c-General Physics 110 Final Review 2.pdf",
        "d-MPT Home Made Practice Final Exam Siena 110.pdf"
    ];

    return examFiles.map(filename => {
        const filePath = path.join(dataDir, filename);
        const buffer = fs.readFileSync(filePath);
        return {
            base64: buffer.toString("base64"),
            mimeType: "application/pdf"
        };
    });
}

export async function POST(request: NextRequest) {
    try {
        if (!process.env.GEMINI_API_KEY) {
            return NextResponse.json(
                { error: "Gemini API key not configured" },
                { status: 500 }
            );
        }

        // Always use the embedded practice exams
        const embeddedExams = loadEmbeddedExams();
        const fileParts = processFiles(embeddedExams);

        const exam = await generateMonteCarloExam(fileParts);

        return NextResponse.json({
            success: true,
            exam,
        });
    } catch (error) {
        console.error("Monte Carlo generation API error:", error);
        return NextResponse.json(
            {
                error: error instanceof Error ? error.message : "Generation failed",
            },
            { status: 500 }
        );
    }
}
