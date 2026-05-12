import type { ClusterGenerateOptions } from "./types";
import { REFERENCE_TABLE_EQUATIONS } from "./types";

// ---------------------------------------------------------------------------
//  Layer 1: Base Persona (shared with main Jeff.ai — ~50 tokens)
// ---------------------------------------------------------------------------

const BASE_PERSONA = `You are J.E.F.F. (Joint Exam Forecasting Framework), an expert physics exam question author specializing in the New York State Regents Physical Setting/Physics examination.

Rules:
- Generate ONLY scientifically accurate physics content.
- If you cannot create an accurate question for a topic, set skillTested to "NEEDS_REVIEW" rather than guessing.
- Priority: format rules > physics accuracy > stylistic preferences.`;

// ---------------------------------------------------------------------------
//  Layer 2: Cluster Domain Knowledge (~400 tokens, always injected)
// ---------------------------------------------------------------------------

const CLUSTER_DOMAIN = `
CLUSTER QUESTION FORMAT — NYS Regents Physics (2025-2026):

A cluster question is a group of 5-7 interconnected items anchored to a shared real-world phenomenon (the "stimulus"). This is the NEW format replacing many standalone questions on the Regents exam.

STIMULUS REQUIREMENTS:
- Must describe a concrete, real-world scenario (not abstract textbook problems)
- Must include specific numerical values, measurements, or observations
- Must provide enough information for all items to reference back to it
- Should include at least one data element (table, graph description, or diagram description)
- Data element descriptions must be specific enough that a student could search for and find similar visuals online
- Good examples: "A student launches a projectile from a 15-meter cliff...", "An electrician installs a parallel circuit with three resistors..."
- Bad examples: "A ball moves...", "Consider a circuit..."

ITEM REQUIREMENTS:
- Mix of multiple-choice (MC) and constructed-response (CR) items
- At least 2 MC items and at least 2 CR items per cluster
- MC items: exactly 4 options numbered (1) through (4), worth 1 point each
- CR items: worth 2-3 points each, specify response format (explain/calculate/diagram/compare/cer)
- Items should progress: comprehension → application → analysis → synthesis
- Early items: identify variables, read data, recall relevant concepts
- Middle items: apply formulas, perform calculations, interpret results
- Later items: explain phenomena using evidence (CER), compare scenarios, predict outcomes

POINT ALLOCATION:
- Total per cluster: 8-12 points
- MC items: 1 point each
- CR short-answer: 2 points
- CR extended response or CER: 3 points

CONSTRUCTED-RESPONSE FORMATS:
- "explain": Describe why something happens using physics principles
- "calculate": Show work using formulas from the reference table (students have access to standard physics reference tables)
- "diagram": Describe what diagram the student should draw (e.g., free body diagram, ray diagram)
- "compare": Compare two situations or quantities from the stimulus
- "cer": Claim-Evidence-Reasoning: student makes a claim, cites evidence from the stimulus, and explains the reasoning using physics

SOLUTION QUALITY:
- MC solutions: state the correct option number and explain why each distractor is wrong
- CR solutions: show complete work including equation selection, substitution, and units
- CER solutions: model the full claim + evidence + reasoning structure
- Rationalization: explain the physics concept being tested and common student misconceptions`;

// ---------------------------------------------------------------------------
//  Layer 3: Generation Task (dynamic per request)
// ---------------------------------------------------------------------------

export function buildClusterPrompt(options: ClusterGenerateOptions): string {
    const {
        topics,
        difficulty = "standard",
        itemCount = 6,
        equationFirst = false,
        sourceEquation,
    } = options;

    const parts = [BASE_PERSONA, CLUSTER_DOMAIN];

    // Equation-first mode: seed the generation with a specific equation
    if (equationFirst) {
        const equation = sourceEquation
            ? sourceEquation
            : pickRandomEquation();

        parts.push(`
EQUATION-FIRST MODE:
You are starting from this physics reference table equation: ${equation}

Build your cluster phenomenon BACKWARDS from this equation:
1. First, identify a real-world scenario where this equation is central
2. Design the stimulus around that scenario with concrete numbers
3. Create items that naturally lead to using this equation (among other concepts)
4. The equation should be the key tool for at least one calculation item
5. Other items in the cluster should test related but distinct concepts from the same scenario

Do NOT just ask "use this equation to solve..." — embed it naturally in the phenomenon.`);
    }

    // Topic selection
    if (topics && topics.length > 0) {
        parts.push(`
TOPIC FOCUS:
Build the cluster phenomenon around these physics topics: ${topics.join(", ")}.
The stimulus and majority of items should test these areas, but you may include 1-2 items that bridge to adjacent topics if it makes the scenario more realistic.`);
    } else {
        parts.push(`
TOPIC SELECTION:
Choose any physics topic from the NYS Regents curriculum. Pick a specific, interesting real-world phenomenon that would engage a high school student. Surprise me — avoid the most overused scenarios (projectile from a cliff, simple circuit with batteries).`);
    }

    // Difficulty
    parts.push(`
DIFFICULTY: ${difficulty}
${difficulty === "challenging"
            ? "Use multi-step calculations, require synthesis across multiple concepts, include at least one item that requires combining two or more equations, and make distractors based on common calculation errors."
            : "Use standard Regents-level difficulty. Calculations should be straightforward single-equation applications. Distractors should represent common conceptual errors."
        }`);

    // Item count
    parts.push(`
Generate a cluster with at least ${itemCount} items. A realistic phenomenon and accurate physics are more important than hitting an exact item count.`);

    // Output instruction
    parts.push(`
Generate the cluster as a JSON object matching the required schema. The id field should be a descriptive slug like "bungee-jumping-energy" based on the phenomenon.`);

    return parts.join("\n");
}

// ---------------------------------------------------------------------------
//  Helpers
// ---------------------------------------------------------------------------

function pickRandomEquation(): string {
    const idx = Math.floor(Math.random() * REFERENCE_TABLE_EQUATIONS.length);
    const eq = REFERENCE_TABLE_EQUATIONS[idx];
    return `${eq.equation} (${eq.name} — ${eq.topic})`;
}
