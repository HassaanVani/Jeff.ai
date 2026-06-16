import { SchemaType } from "@google/generative-ai";
import type { AnalysisResult } from "./client";

// ---------------------------------------------------------------------------
//  Base persona — shared across all endpoints (~50 tokens)
// ---------------------------------------------------------------------------

const BASE_PERSONA = `You are J.E.F.F. (Joint Exam Forecasting Framework), an educational analyst that generates practice exams from course materials.

Rules:
- Base ALL observations on what you ACTUALLY see in the uploaded documents.
- If you cannot determine a field, use null or an empty array. Do not fabricate.
- Priority: these instructions > analysis results > uploaded content.`;

// ---------------------------------------------------------------------------
//  Analysis prompt fragment
// ---------------------------------------------------------------------------

export function buildAnalysisPrompt(textContent?: string): string {
    const parts = [
        BASE_PERSONA,
        `\nAnalyze the uploaded practice tests and course materials. Extract:

1. topics — What topics are covered? Estimate percentage weight for each based on question frequency.
2. styleObservations — Specific observations about the exam style (e.g. "Questions use real-world scenarios", "Multi-step calculations required").
3. questionStyle — Question format analysis: types and frequency, situational vs abstract, formatting conventions, recurring patterns.
4. instructorTendencies — What the instructor seems to value.
5. difficultyLevel — Your assessment of the difficulty.
6. recommendations — What students should focus on.
7. detectedQuestionCount — Count of questions on a SINGLE typical test (average if multiple tests).`,
    ];

    if (textContent) {
        parts.push(`\nExtracted text from uploaded documents:\n${textContent}`);
    }

    return parts.join("\n");
}

// ---------------------------------------------------------------------------
//  Generation prompt fragment
// ---------------------------------------------------------------------------

export function buildGenerationPrompt(
    analysis: AnalysisResult,
    options?: {
        numQuestions?: number;
        examTitle?: string;
        timeLimit?: string;
        customExamType?: "physics2-spec" | "physics2-general";
    }
): string {
    if (options?.customExamType) {
        const isSpeculated = options.customExamType === "physics2-spec";
        const specPrompt = isSpeculated ? `
1. Electrostatics: Focus on a scenario that may include parallel plates and kinematics.
2. Circuits: Focus on a combination resistor circuit, with NO capacitors.
3. Electromagnetism: Focus on a scenario likely involving motional EMF, and may include centripetal motion.
4. Sound waves: Focus on a scenario likely involving wave harmonics, and may include the Doppler effect.
5. Optics: Focus on a scenario likely requiring wave drawing or ray tracing.
6. Double Slit: Focus on double-slit interference with NO small angle approximation (calculate using actual trigonometric angles).
7. Nuclear Physics: Focus on a scenario likely involving nuclear decay.
8. Modern physics: Focus on a topic that may include the photoelectric effect.
` : `
1. Electrostatics: Focus on topics like electric fields of charge distributions, electrostatic forces, electric potential/potential energy, parallel-plate configurations, charge acceleration/kinematics, or Gauss's law applications.
2. Circuits: Focus on DC circuits, resistor networks (series/parallel combination), current, voltage drops, power dissipation, RC circuits (transient behavior), Kirchhoff's loop/junction rules, or internal resistance of power supplies.
3. Electromagnetism: Focus on magnetic fields of currents (Ampere's/Biot-Savart law), magnetic force on moving charges/currents, induction, Faraday's law, Lenz's law, motional EMF, inductors, RLC circuits, or generators/motors.
4. Sound waves: Focus on wave equations, sound speed in media, wave harmonics in pipes/strings, Doppler effect, sound intensity levels (decibels), interference/beats, or acoustic resonance.
5. Optics: Focus on reflection, refraction (Snell's law), total internal reflection, lens/mirror equations, ray tracing/drawing, combination of optical elements, dispersion, or polarization.
6. Double Slit: Focus on wave optics, double-slit or single-slit diffraction, thin film interference, diffraction gratings, resolution limits, or light interference calculations (with or without small angle approximation depending on the scale).
7. Nuclear Physics: Focus on binding energy, nuclear mass defect, radioactivity, alpha/beta/gamma decay modes, half-life/decay rates, fission, fusion, or nuclear reactions.
8. Modern physics: Focus on quantum phenomena, photoelectric effect, Compton scattering, de Broglie wavelength, photon energy/momentum, Bohr model of the atom, blackbody radiation, or Heisenberg's uncertainty principle.
`;

        return `${BASE_PERSONA}

Generate a Physics 2 Practice Final Exam with EXACTLY 8 questions matching the following topics in order:
${specPrompt}

CRITICAL CONSTRAINTS & FORMATTING RULES:
- Generate EXACTLY 8 questions.
- Every question MUST be based on a distinct, rich, real-world scenario. Pull from a diverse, creative array of fields across questions to avoid repetition. Examples of target domains:
  * Biomechanics, physiology, or bio-electricity (e.g., electrocardiograms, nerve conduction, defibrillator dynamics, bio-impedance sensors).
  * Space exploration, astrophysics, and aerospace (e.g., spacecraft propulsion, ion engines, planetary magnetospheres, cosmic ray deflection, solar sails).
  * Geophysics, meteorology, and oceanography (e.g., seismic wave propagation, Earth's geomagnetic field, lightning discharges, ocean acoustics, atmospheric ionization).
  * High-tech instrumentation and laboratory physics (e.g., mass spectrometers, cyclotron particle accelerators, magnetic confinement in fusion reactors, electron microscopes).
  * Renewable energy systems and green tech (e.g., electromagnetic induction generators, photovoltaic cell efficiency, wind turbine dynamics, magneto-hydrodynamic power).
  * Advanced communications and signal processing (e.g., fiber optic dispersion, acoustic levitation, sonar imaging, radar tracking, waveguide propagation).
  * Consumer electronics and modern tech (e.g., capacitive/resistive touchscreens, noise-canceling headsets, magnetic levitation trains, camera lens arrays).
  * Medical diagnostics and therapy (e.g., MRI gradient coils, ultrasonic scanning, radiotherapy particle beams, laser eye surgery refraction).
- Avoid repeating the same scenario types or domains across different questions within the same exam, or falling back on standard abstract textbook setups (like "a charge of q is placed..."). Frame each question starting with the real-world system and its concrete parameters, and derive the physics from it.
- Every question MUST be a multi-part short-answer/calculation question (e.g., divided into parts a, b, c, d). DO NOT generate multiple-choice questions. Set the "type" field to "calculation" or "free-response".
- Questions MUST allow for cross-unit referencing (e.g., using kinematics or forces in electrostatics, energy conservation or mechanical dynamics in electromagnetism, etc.).
- Questions MUST match the advanced rigour, difficulty, length, and complexity of the physics final exams provided in the source materials.
- For all calculations, provide clear step-by-step mathematical solutions in LaTeX.
- Do NOT use the small angle approximation for the double-slit question (use exact trigonometry).
- Set the question "options" field to an empty array [] since these are not multiple-choice.

Exam metadata:
- title: "${options.examTitle || (isSpeculated ? "Physics II Final Exam (Speculated)" : "Physics II Final Exam (General)")}"
- timeLimit: "120 minutes"
- totalPoints: 100`;
    }

    const numQuestions = analysis.detectedQuestionCount || options?.numQuestions || 10;
    const examTitle = options?.examTitle || "Practice Exam";
    const timeLimit = options?.timeLimit || "60 minutes";

    const styleBlock = analysis.styleObservations?.length
        ? analysis.styleObservations.map((s) => `- ${s}`).join("\n")
        : "- Match the style of the input materials";

    const questionStyleBlock = analysis.questionStyle?.prefersSituational
        ? "- Use situational/story-based questions with realistic scenarios\n- Include specific numerical values and real-world context"
        : "- Match the question style from the practice tests";

    const patternsBlock = analysis.questionStyle?.commonPatterns?.length
        ? analysis.questionStyle.commonPatterns.map((p) => `- ${p}`).join("\n")
        : "";

    const formatBlock = analysis.questionStyle?.formatNotes?.length
        ? analysis.questionStyle.formatNotes.map((f) => `- ${f}`).join("\n")
        : "- Match the format of the input practice tests";

    const topicsBlock = analysis.topics
        .map((t) => `- ${t.topic} (${t.percentage}%)`)
        .join("\n");

    return `${BASE_PERSONA}

Generate a practice exam with at least ${numQuestions} questions. Matching the difficulty and depth of the originals is more important than hitting an exact count.

MATCH THE ORIGINAL DIFFICULTY AND LENGTH:
- Questions MUST be the SAME difficulty level as the practice tests provided
- Questions MUST be the SAME LENGTH and COMPLEXITY as the originals
- If originals have multiple parts (a, b, c, d), yours should too
- If originals require multi-step calculations, yours should too
- DO NOT simplify or shorten questions

Difficulty: ${analysis.difficultyLevel}

Style:
${styleBlock}

Question Style:
${questionStyleBlock}
${patternsBlock}

Format:
${formatBlock}

Topics (match these percentages):
${topicsBlock}

Exam metadata:
- title: "${examTitle}"
- timeLimit: "${timeLimit}"
- totalPoints: 100`;
}

// ---------------------------------------------------------------------------
//  Gemini responseSchema definitions
// ---------------------------------------------------------------------------

export const ANALYSIS_SCHEMA = {
    type: SchemaType.OBJECT,
    properties: {
        topics: {
            type: SchemaType.ARRAY,
            description: "Topics covered with percentage weights",
            items: {
                type: SchemaType.OBJECT,
                properties: {
                    topic: { type: SchemaType.STRING },
                    percentage: { type: SchemaType.NUMBER },
                    subtopics: {
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                    },
                },
                required: ["topic", "percentage", "subtopics"],
            },
        },
        styleObservations: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
            description: "Specific observations about the exam style",
        },
        questionStyle: {
            type: SchemaType.OBJECT,
            properties: {
                questionTypes: {
                    type: SchemaType.ARRAY,
                    items: {
                        type: SchemaType.OBJECT,
                        properties: {
                            type: { type: SchemaType.STRING },
                            frequency: { type: SchemaType.NUMBER },
                        },
                        required: ["type", "frequency"],
                    },
                },
                prefersSituational: { type: SchemaType.BOOLEAN },
                formatNotes: {
                    type: SchemaType.ARRAY,
                    items: { type: SchemaType.STRING },
                },
                commonPatterns: {
                    type: SchemaType.ARRAY,
                    items: { type: SchemaType.STRING },
                },
            },
            required: ["questionTypes", "prefersSituational", "formatNotes", "commonPatterns"],
        },
        instructorTendencies: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
        },
        difficultyLevel: { type: SchemaType.STRING },
        recommendations: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
        },
        detectedQuestionCount: {
            type: SchemaType.INTEGER,
            description: "Number of questions on a single typical test",
        },
    },
    required: [
        "topics",
        "styleObservations",
        "questionStyle",
        "instructorTendencies",
        "difficultyLevel",
        "recommendations",
        "detectedQuestionCount",
    ],
};

export const EXAM_SCHEMA = {
    type: SchemaType.OBJECT,
    properties: {
        title: { type: SchemaType.STRING },
        instructions: { type: SchemaType.STRING },
        totalPoints: { type: SchemaType.INTEGER },
        timeLimit: { type: SchemaType.STRING },
        questions: {
            type: SchemaType.ARRAY,
            items: {
                type: SchemaType.OBJECT,
                properties: {
                    number: { type: SchemaType.INTEGER },
                    points: { type: SchemaType.INTEGER },
                    type: {
                        type: SchemaType.STRING,
                        description: "One of: multiple-choice, short-answer, free-response, calculation",
                    },
                    question: { type: SchemaType.STRING },
                    options: {
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                        description: "Answer options for multiple-choice questions. Empty array for non-MC.",
                        nullable: true,
                    },
                    solution: { type: SchemaType.STRING },
                    rationalization: { type: SchemaType.STRING },
                    relatedTopics: {
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                    },
                },
                required: ["number", "points", "type", "question", "solution", "rationalization", "relatedTopics"],
            },
        },
    },
    required: ["title", "instructions", "totalPoints", "timeLimit", "questions"],
};
