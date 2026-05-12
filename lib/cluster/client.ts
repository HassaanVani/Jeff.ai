import { GoogleGenerativeAI } from "@google/generative-ai";
import type {
    ClusterQuestion,
    ClusterGenerateOptions,
    GeneratedCluster,
} from "./types";
import { buildClusterPrompt } from "./prompts";
import { CLUSTER_SCHEMA } from "./schema";
import { validateCluster } from "./validation";

// ---------------------------------------------------------------------------
//  Cluster generation pipeline
//  Same primary/backup model pattern as lib/gemini/client.ts
// ---------------------------------------------------------------------------

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

const PRIMARY_MODEL = "gemini-3-flash-preview";
const BACKUP_MODEL = "gemini-2.5-pro";

function getModel(useBackup: boolean) {
    return genAI.getGenerativeModel({
        model: useBackup ? BACKUP_MODEL : PRIMARY_MODEL,
        generationConfig: {
            temperature: 0.8, // Slightly higher than exam gen for creative scenarios
            topP: 0.95,
            responseMimeType: "application/json",
            responseSchema: CLUSTER_SCHEMA as Parameters<typeof genAI.getGenerativeModel>[0]["generationConfig"] extends { responseSchema?: infer S } ? S : never,
        },
    });
}

/**
 * Generate a single cluster question.
 * Returns the cluster with validation metadata.
 */
export async function generateCluster(
    options: ClusterGenerateOptions
): Promise<GeneratedCluster> {
    const prompt = buildClusterPrompt(options);
    const modelName = PRIMARY_MODEL;

    try {
        const model = getModel(false);
        const result = await model.generateContent(prompt);
        const cluster = JSON.parse(result.response.text()) as ClusterQuestion;

        const validation = validateCluster(cluster);

        return {
            cluster,
            metadata: {
                topicsRequested: options.topics ?? [],
                generationModel: modelName,
                validationPassed: validation.valid,
                validationIssues: validation.issues,
                equationFirstMode: options.equationFirst ?? false,
                sourceEquation: options.sourceEquation,
            },
        };
    } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error("Primary model failed:", errorMsg);

        // Backup model attempt
        try {
            const backupModel = getModel(true);
            console.log("Trying backup model for cluster generation...");
            const result = await backupModel.generateContent(prompt);
            const cluster = JSON.parse(
                result.response.text()
            ) as ClusterQuestion;

            const validation = validateCluster(cluster);

            return {
                cluster,
                metadata: {
                    topicsRequested: options.topics ?? [],
                    generationModel: BACKUP_MODEL,
                    validationPassed: validation.valid,
                    validationIssues: validation.issues,
                    equationFirstMode: options.equationFirst ?? false,
                    sourceEquation: options.sourceEquation,
                },
            };
        } catch (backupError) {
            const backupMsg =
                backupError instanceof Error
                    ? backupError.message
                    : String(backupError);
            console.error("Backup model also failed:", backupMsg);
            throw new Error(`Cluster generation failed: ${errorMsg}`);
        }
    }
}
