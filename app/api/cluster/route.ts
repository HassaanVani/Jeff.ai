import { NextRequest, NextResponse } from "next/server";
import { generateCluster } from "@/lib/cluster/client";
import type { ClusterGenerateOptions } from "@/lib/cluster/types";

export const maxDuration = 120; // Cluster generation can take longer

export async function POST(request: NextRequest) {
    try {
        const body: ClusterGenerateOptions = await request.json();

        if (!process.env.GEMINI_API_KEY) {
            return NextResponse.json(
                { error: "Gemini API key not configured" },
                { status: 500 }
            );
        }

        const result = await generateCluster(body);

        return NextResponse.json({
            success: true,
            ...result,
        });
    } catch (error) {
        console.error("Cluster generation API error:", error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : "Cluster generation failed",
            },
            { status: 500 }
        );
    }
}
