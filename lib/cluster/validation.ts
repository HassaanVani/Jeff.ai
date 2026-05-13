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

    if (!cluster.items || cluster.items.length < 3) {
        issues.push(
            `Only ${cluster.items?.length ?? 0} items (need ≥3).`
        );
    }

    // --- Item type mix ---

    const mcCount = cluster.items?.filter((i) => i.type === "multiple-choice").length ?? 0;
    const crCount = cluster.items?.filter((i) => i.type === "constructed-response").length ?? 0;

    if (mcCount < 2) {
        issues.push(`Only ${mcCount} MC items (need ≥2)`);
    }
    if (crCount < 1) {
        issues.push(`Only ${crCount} CR items (need ≥1)`);
    }

    // --- Issue #3 Fix: Item progression check ---
    // Items should progress from comprehension → analysis → synthesis.
    // Early items should be simpler (MC), final item should be higher-order (CR).

    if (cluster.items && cluster.items.length >= 3) {
        const firstItem = cluster.items[0];
        const lastItem = cluster.items[cluster.items.length - 1];

        // First item should be MC (comprehension/recall)
        if (firstItem && firstItem.type !== "multiple-choice") {
            issues.push(
                `Item progression: first item should be MC (comprehension), but is ${firstItem.type}. ` +
                `NYS clusters start with simpler recall/identification items.`
            );
        }

        // Last item should be CR (synthesis/evaluation) — not MC
        if (lastItem && lastItem.type !== "constructed-response") {
            issues.push(
                `Item progression: final item should be CR (synthesis/evaluation), but is ${lastItem.type}. ` +
                `NYS clusters end with explanation, CER, or comparison items.`
            );
        }
    }

    // --- Per-item validation ---

    const numbers = new Set<number>();
    const mcCorrectOptions: string[] = [];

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

            // Issue #4 partial: Check distractor quality — options should have varied content
            if (item.options && item.options.length === 4) {
                const uniqueOptions = new Set(item.options.map(o => o.trim().toLowerCase()));
                if (uniqueOptions.size < 4) {
                    issues.push(
                        `Item ${item.number}: MC options contain duplicates`
                    );
                }
            }

            // Track correct option numbers for distractor diversity check (Issue #4)
            const correctMatch = item.solution?.match(/\((\d)\)/);
            if (correctMatch) {
                mcCorrectOptions.push(correctMatch[1]);
            }
        }

        // CR: must have response format; points 1-3 (Issue #5: widened from 2-3)
        if (item.type === "constructed-response") {
            if (!item.responseFormat) {
                issues.push(
                    `Item ${item.number}: CR item missing responseFormat`
                );
            }
            if (item.points < 1 || item.points > 3) {
                issues.push(
                    `Item ${item.number}: CR items should be 1-3 points (is ${item.points})`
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

    // --- Issue #4 Fix: MC correct answer diversity ---
    // If all MC items have the same correct option, the cluster has a pattern problem
    if (mcCorrectOptions.length >= 3) {
        const allSame = mcCorrectOptions.every((o) => o === mcCorrectOptions[0]);
        if (allSame) {
            issues.push(
                `All ${mcCorrectOptions.length} MC items have the same correct answer (${mcCorrectOptions[0]}). ` +
                `Correct answers should vary across items.`
            );
        }
    }

    // --- Issue #5 Fix: Wider point tolerance ---

    const pointSum = cluster.items?.reduce((sum, i) => sum + (i.points || 0), 0) ?? 0;
    if (cluster.totalPoints && Math.abs(pointSum - cluster.totalPoints) > 2) {
        issues.push(
            `Item points sum (${pointSum}) doesn't match totalPoints (${cluster.totalPoints})`
        );
    }

    // --- Issue #4 Fix: Tighter data reference check ---
    // Check that at least one item specifically references a data element by label or type keyword
    const stimulusHasData =
        cluster.stimulus?.dataElements && cluster.stimulus.dataElements.length > 0;
    if (stimulusHasData && cluster.items) {
        // Build a set of specific references to look for
        const dataRefs: string[] = [];
        for (const d of cluster.stimulus.dataElements) {
            // Add the element type (e.g., "table", "graph")
            dataRefs.push(d.type.toLowerCase());
            // Add the label prefix before the colon (e.g., "Table 1", "Graph 1")
            const labelPrefix = d.label.split(":")[0]?.trim().toLowerCase();
            if (labelPrefix) dataRefs.push(labelPrefix);
        }

        // Check each item individually — at least one must reference a specific data element
        const anyItemReferencesData = cluster.items.some((item) => {
            const qLower = item.question.toLowerCase();
            return dataRefs.some((ref) => qLower.includes(ref));
        });

        if (!anyItemReferencesData) {
            issues.push(
                "No items reference specific stimulus data elements (e.g., 'Table 1', 'Graph 1'). " +
                "At least one item should direct students to use the provided data."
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
