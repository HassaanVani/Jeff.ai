import type { ClusterQuestion } from "./types";

// ---------------------------------------------------------------------------
//  Post-parse validation for generated clusters
//  Code-level only — no extra API call needed (Claude Code lesson §4, Option A)
// ---------------------------------------------------------------------------

export interface ClusterValidationResult {
    valid: boolean;
    issues: string[];
}

/**
 * Validates a generated cluster for structural integrity and Regents compliance.
 * Lenient on warnings, strict on structure.
 */
export function validateCluster(cluster: ClusterQuestion): ClusterValidationResult {
    const issues: string[] = [];

    // --- Stimulus validation ---

    if (!cluster.stimulus?.phenomenon || cluster.stimulus.phenomenon.length < 80) {
        issues.push(
            `Stimulus phenomenon is too short (${cluster.stimulus?.phenomenon?.length ?? 0} chars, need ≥80). A real-world scenario needs substance.`
        );
    }

    if (!cluster.stimulus?.title || cluster.stimulus.title.trim() === "") {
        issues.push("Missing stimulus title");
    }

    if (!cluster.stimulus?.dataElements || cluster.stimulus.dataElements.length === 0) {
        issues.push("Stimulus has no data elements (tables, graphs, diagrams). Regents clusters require at least one.");
    }

    if (!cluster.stimulus?.physicsTopics || cluster.stimulus.physicsTopics.length === 0) {
        issues.push("No physics topics identified in stimulus");
    }

    // --- Item count ---

    if (!cluster.items || cluster.items.length < 5) {
        issues.push(
            `Only ${cluster.items?.length ?? 0} items (need ≥5). Regents clusters have 5-7 items.`
        );
    }

    // --- Item type mix ---

    const mcCount = cluster.items?.filter((i) => i.type === "multiple-choice").length ?? 0;
    const crCount = cluster.items?.filter((i) => i.type === "constructed-response").length ?? 0;

    if (mcCount < 2) {
        issues.push(`Only ${mcCount} MC items (need ≥2)`);
    }
    if (crCount < 2) {
        issues.push(`Only ${crCount} CR items (need ≥2)`);
    }

    // --- Per-item validation ---

    const numbers = new Set<number>();

    for (const item of cluster.items ?? []) {
        // Sequential numbering
        if (numbers.has(item.number)) {
            issues.push(`Duplicate item number: ${item.number}`);
        }
        numbers.add(item.number);

        // MC: must have exactly 4 options
        if (item.type === "multiple-choice") {
            if (!item.options || item.options.length !== 4) {
                issues.push(
                    `Item ${item.number}: MC question must have exactly 4 options (has ${item.options?.length ?? 0})`
                );
            }
            if (item.points !== 1) {
                issues.push(
                    `Item ${item.number}: MC items should be 1 point (is ${item.points})`
                );
            }
        }

        // CR: must have response format
        if (item.type === "constructed-response") {
            if (!item.responseFormat) {
                issues.push(
                    `Item ${item.number}: CR item missing responseFormat`
                );
            }
            if (item.points < 2 || item.points > 3) {
                issues.push(
                    `Item ${item.number}: CR items should be 2-3 points (is ${item.points})`
                );
            }
        }

        // Required fields
        if (!item.question || item.question.trim() === "") {
            issues.push(`Item ${item.number}: empty question text`);
        }
        if (!item.solution || item.solution.trim() === "") {
            issues.push(`Item ${item.number}: missing solution`);
        }
        if (!item.rationalization || item.rationalization.trim() === "") {
            issues.push(`Item ${item.number}: missing rationalization`);
        }
        if (!item.skillTested || item.skillTested.trim() === "") {
            issues.push(`Item ${item.number}: missing skillTested`);
        }
    }

    // --- Point total ---

    const pointSum = cluster.items?.reduce((sum, i) => sum + (i.points || 0), 0) ?? 0;
    if (cluster.totalPoints && Math.abs(pointSum - cluster.totalPoints) > 1) {
        issues.push(
            `Item points sum (${pointSum}) doesn't match totalPoints (${cluster.totalPoints})`
        );
    }

    // --- Data reference check ---
    // At least one item should reference data from the stimulus
    const stimulusHasData =
        cluster.stimulus?.dataElements && cluster.stimulus.dataElements.length > 0;
    if (stimulusHasData && cluster.items) {
        const itemTexts = cluster.items.map((i) => i.question.toLowerCase()).join(" ");
        const dataLabels = cluster.stimulus.dataElements.map((d) =>
            d.label.toLowerCase()
        );
        const referencesData = dataLabels.some(
            (label) =>
                itemTexts.includes("table") ||
                itemTexts.includes("graph") ||
                itemTexts.includes("diagram") ||
                itemTexts.includes("data") ||
                itemTexts.includes(label.split(":")[0] ?? "")
        );
        if (!referencesData) {
            issues.push(
                "No items appear to reference the stimulus data elements. At least one item should use the provided data."
            );
        }
    }

    // --- NEEDS_REVIEW check ---
    const needsReview = cluster.items?.filter(
        (i) => i.skillTested === "NEEDS_REVIEW"
    );
    if (needsReview && needsReview.length > 0) {
        issues.push(
            `${needsReview.length} item(s) flagged as NEEDS_REVIEW — model was uncertain about accuracy`
        );
    }

    if (issues.length > 0) {
        console.warn("Cluster validation issues:", issues);
    }

    return { valid: issues.length === 0, issues };
}
