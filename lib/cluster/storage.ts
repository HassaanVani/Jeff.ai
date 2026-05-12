import type { GeneratedCluster } from "./types";

// ---------------------------------------------------------------------------
//  LocalStorage persistence for generated clusters
//  Each cluster is a permanent artifact — always cached, always exportable
// ---------------------------------------------------------------------------

const STORAGE_KEY = "jeff_clusters";

export interface SavedCluster {
    id: string;
    title: string;
    topics: string[];
    totalPoints: number;
    itemCount: number;
    difficulty: string;
    createdAt: string;
    data: GeneratedCluster;
}

/**
 * Save a generated cluster to localStorage.
 */
export function saveCluster(generated: GeneratedCluster): string {
    const saved = getSavedClusters();
    const id = `cluster-${Date.now()}`;

    const entry: SavedCluster = {
        id,
        title: generated.cluster.stimulus.title,
        topics: generated.cluster.stimulus.physicsTopics,
        totalPoints: generated.cluster.totalPoints,
        itemCount: generated.cluster.items.length,
        difficulty: generated.cluster.difficultyLevel,
        createdAt: new Date().toISOString(),
        data: generated,
    };

    saved.unshift(entry); // newest first

    if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    }

    return id;
}

/**
 * Get all saved clusters (metadata only for listing).
 */
export function getSavedClusters(): SavedCluster[] {
    if (typeof window === "undefined") return [];
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

/**
 * Load a specific cluster by ID.
 */
export function loadCluster(id: string): GeneratedCluster | null {
    const saved = getSavedClusters();
    const entry = saved.find((s) => s.id === id);
    return entry?.data ?? null;
}

/**
 * Delete a cluster by ID.
 */
export function deleteCluster(id: string): void {
    const saved = getSavedClusters().filter((s) => s.id !== id);
    if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    }
}

/**
 * Export a cluster as a JSON file download.
 */
export function exportClusterJSON(generated: GeneratedCluster): void {
    const blob = new Blob([JSON.stringify(generated, null, 2)], {
        type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cluster-${generated.cluster.stimulus.title.toLowerCase().replace(/\s+/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Export a cluster as a formatted text file.
 */
export function exportClusterText(generated: GeneratedCluster): void {
    const { cluster } = generated;
    const lines: string[] = [];

    lines.push(`CLUSTER QUESTION: ${cluster.stimulus.title}`);
    lines.push(`Topics: ${cluster.stimulus.physicsTopics.join(", ")}`);
    lines.push(`Total Points: ${cluster.totalPoints}`);
    lines.push(`Estimated Time: ${cluster.estimatedTime}`);
    lines.push(`Difficulty: ${cluster.difficultyLevel}`);
    lines.push("");
    lines.push("═".repeat(60));
    lines.push("STIMULUS");
    lines.push("═".repeat(60));
    lines.push("");
    lines.push(cluster.stimulus.phenomenon);
    lines.push("");

    for (const data of cluster.stimulus.dataElements) {
        lines.push(`[${data.type.toUpperCase()}] ${data.label}`);
        lines.push(data.content);
        lines.push("");
    }

    lines.push("═".repeat(60));
    lines.push("QUESTIONS");
    lines.push("═".repeat(60));

    for (const item of cluster.items) {
        lines.push("");
        const typeTag = item.type === "multiple-choice" ? "[MC]" : "[CR]";
        lines.push(
            `${item.number}. ${typeTag} (${item.points} pt${item.points > 1 ? "s" : ""}) ${item.question}`
        );

        if (item.options) {
            for (const opt of item.options) {
                lines.push(`   ${opt}`);
            }
        }

        if (item.responseFormat) {
            lines.push(`   Response format: ${item.responseFormat}`);
        }
    }

    lines.push("");
    lines.push("═".repeat(60));
    lines.push("ANSWER KEY");
    lines.push("═".repeat(60));

    for (const item of cluster.items) {
        lines.push("");
        lines.push(`${item.number}. SOLUTION: ${item.solution}`);
        lines.push(`   EXPLANATION: ${item.rationalization}`);
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cluster-${cluster.stimulus.title.toLowerCase().replace(/\s+/g, "-")}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
