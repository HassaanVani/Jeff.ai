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
//  Layer 2: Cluster Domain Knowledge + Few-Shot Example
//  Grounded in official NYS 2025 sample clusters (Cluster-Info/ PDFs)
// ---------------------------------------------------------------------------

const CLUSTER_DOMAIN = `
CLUSTER QUESTION FORMAT — NYS Regents Physics (2025-2026):

A cluster question is a group of 5 interconnected items anchored to a shared real-world phenomenon (the "stimulus"). This is the NEW format replacing many standalone questions on the Regents exam.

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
- At least 2 MC items and at least 1 CR item per cluster
- MC items: exactly 4 options numbered (1) through (4)
- CR items: specify response format (explain/calculate/diagram/compare/cer)
- CRITICAL — items MUST progress in cognitive demand:
  * Items 1-2: comprehension/recall — identify variables, read data, recall concepts
  * Items 3-4: application/analysis — apply formulas, perform calculations, interpret results
  * Item 5+: synthesis/evaluation — explain phenomena using CER, compare scenarios, predict outcomes
- Each MC option must be a plausible answer that a student with a specific misconception would choose. Never include obviously wrong options.
- Vary which option number is correct across items — do NOT make the answer always (3) or always (4).

POINT ALLOCATION:
- Each item is typically worth 1 point (both MC and CR)
- Some CR items may be worth 2 points for multi-step work
- Total per cluster: typically 5-7 points
- These are guidelines, not rigid rules — match the complexity of the phenomenon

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
- Rationalization: explain the physics concept being tested and common student misconceptions

NYS STANDARDS ALIGNMENT:
Each item should align to a specific NYS Science Learning Standard. Common standards include but are not limited to:
- HS-PS2-1: Newton's Second Law (net force, mass, acceleration)
- HS-PS2-2: Conservation of momentum
- HS-PS2-3: Reducing force in collisions (impulse)
- HS-PS2-4: Gravitational and electrostatic forces
- HS-PS2-5: Electric current and magnetic fields
- HS-PS3-1: Energy change calculations
- HS-PS3-2: Macroscopic energy (KE + PE)
- HS-PS3-3: Energy conversion devices
- HS-PS3-5: Energy change due to interacting fields
- HS-PS3-6: Ohm's Law
- HS-PS4-1: Wave properties (period, frequency, wavelength)
- HS-PS4-6: Electromagnetic wave technology
- HS-ETS1-3: Engineering trade-offs

=== OFFICIAL NYS EXAMPLE (from 2025 Physics Sampler) ===

The following is a REAL cluster from the official NYS Regents Physics 2025 sampler. Use this as the gold standard for format, tone, and structure.

STIMULUS: "World Record Jumps"
Athletes competing in track and field competitions use speed as well as technique to excel in their specific events. In the long jump and the high jump, an athlete must propel themself into the air with as much speed as possible.

In the long jump, an athlete sprints along a runway and jumps as far as possible into a sandpit. The long jump distance is measured as the horizontal distance from the takeoff board to the closest indentation in the sand.

Michael Powell set the world record for the long jump at the 1991 World Championships in Tokyo.

[TABLE] Table 1: Measurements from Michael Powell's Record Jump
Mass of Michael Powell: 79.4 kg
Time on runway: 6.36 s
Horizontal speed at end of runway: 11.8 m/s
Time in air: 0.7585 s
Initial vertical velocity component of jump: 3.7 m/s
Initial horizontal velocity component of jump: 11.8 m/s

ITEM 1 [CR, 1 pt, HS-PS2-1]: Use one or more mathematical relationships to support or refute the claim that the magnitude of the average net horizontal force causing Michael Powell to accelerate along the runway was 180. newtons.
ANSWER: Refute. a = Δv/t = (11.8 − 0) / 6.36 = 1.86 m/s². F_net = ma = (79.4)(1.86) = 148 N, not 180 N.

ITEM 2 [MC, 1 pt, HS-PS2-1]: Based on your analysis of the data in Table 1, what is Michael Powell's resulting world record long jump horizontal distance?
(1) 4.48 m  (2) 7.10 m  (3) 8.95 m  (4) 15.6 m
ANSWER: (3). d = v·t = (11.8)(0.7585) = 8.95 m.

[Stimulus evolves: same phenomenon, different athlete/event]
In the high jump, 55-kg Yaroslava Mahuchikh set the world record of 2.10 m.

ITEM 3 [MC, 1 pt, HS-PS2-1]: Which mathematical model includes data to calculate the initial vertical velocity needed for a 5.0-kg mass to travel to 2.10 m?
(1) (2)(55)(2.10)  (2) (2)(9.8)(2.10)  (3) (2)(9.8)(5)  (4) (2)(55)(5)
ANSWER: (2). v² = 2ad = (2)(9.8)(2.10).

ITEM 4 [MC, 1 pt, HS-PS2-1]: Based on Graph 1 (height vs. time), which claim correctly describes forces and motion during the jump?
(1) Balanced / constant speed  (2) Balanced / speed changed  (3) Unbalanced / constant speed  (4) Unbalanced / speed changed
ANSWER: (4). Gravity is unbalanced, causing acceleration (speed changes).

ITEM 5 [CR, 1 pt, HS-PS2-3]: Compared to landing on a hard platform, the mat protects the jumper. Indicate force magnitude and stopping time during mat impact vs. hard platform.
ANSWER: Force: Smaller, Time: Greater. Mat increases stopping time, reducing force (impulse-momentum: FΔt = Δp).

=== END OF EXAMPLE ===

KEY OBSERVATIONS FROM THIS EXAMPLE:
- All 5 items are 1 point each (total 5 points)
- 3 MC + 2 CR items
- Items progress: calculation → data interpretation → model selection → graph analysis → conceptual application
- Stimulus evolves mid-cluster (long jump → high jump) staying within the same phenomenon
- MC distractors are plausible calculation errors, not random numbers
- Correct answers vary: (3), (2), (4) — not always the same option
- All items align to specific HS-PS standards`;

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
        theme,
        avoidTheme,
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

    // Topic / standards selection
    if (topics && topics.length > 0) {
        parts.push(`
STANDARDS FOCUS:
Build the cluster to assess these NYS standards: ${topics.join(", ")}.
The stimulus and majority of items should align to these standards, but you may include 1-2 items that bridge to adjacent standards if it makes the scenario more realistic.
Use the standard codes in your nyssStandards field.`);
    } else {
        parts.push(`
TOPIC SELECTION:
Choose any physics topic from the NYS Regents curriculum. Pick a specific, interesting real-world phenomenon that would engage a high school student. Surprise me — avoid the most overused scenarios (projectile from a cliff, simple circuit with batteries).`);
    }

    // Theme — optional real-world context
    if (theme && theme.trim()) {
        parts.push(`
THEME CONSTRAINT:
The user wants the cluster phenomenon to involve: "${theme.trim()}"
Build your real-world scenario around this theme. Be specific and creative — for example:
- If the theme is "planes", use a specific aircraft like an F-22 Raptor or Boeing 747
- If the theme is "basketball", set the scenario during an NBA game with real physics
- If the theme is "cooking", use thermodynamics of a specific recipe
The theme must feel natural, not forced. Every item should plausibly connect to the themed phenomenon.`);
    }

    if (avoidTheme && avoidTheme.trim()) {
        parts.push(`
AVOID CONSTRAINT:
The user specifically wants to AVOID the following scenarios or themes: "${avoidTheme.trim()}"
Under NO circumstances should the phenomenon involve these elements. Pick something entirely different.`);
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
