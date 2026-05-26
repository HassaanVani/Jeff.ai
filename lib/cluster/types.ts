// ---------------------------------------------------------------------------
//  Cluster Question Domain Types
//  NYS Regents Physics 2025-2026 cluster format
// ---------------------------------------------------------------------------

/**
 * A data element embedded in the stimulus — tables, graphs, diagrams, etc.
 * `content` is always text: either literal data or a description specific
 * enough for the user to find/recreate the visual via search.
 */
export interface DataElement {
    type: "table" | "graph" | "diagram" | "passage" | "equation";
    label: string;    // e.g. "Table 1: Velocity vs. Time Data"
    content: string;  // Text content or googlable description
}

/**
 * The shared phenomenon/scenario that anchors a cluster.
 * Every item in the cluster references back to this stimulus.
 */
export interface ClusterStimulus {
    title: string;              // e.g. "Bungee Jumping", "Automotive Optics"
    phenomenon: string;         // Real-world scenario (1-3 paragraphs)
    dataElements: DataElement[];
    physicsTopics: string[];    // Primary topics (e.g. ["Kinematics", "Energy"])
    nyssStandards: string[];    // Aligned NYS standards (e.g. ["PS2.A", "PS3.B"])
}

/**
 * A single item within a cluster — either multiple-choice or constructed-response.
 */
export interface ClusterItem {
    number: number;
    type: "multiple-choice" | "constructed-response";
    points: number;             // 1 for MC, 2-3 for CR
    question: string;

    // MC-specific
    options?: string[];         // 4 options: ["(1) ...", "(2) ...", "(3) ...", "(4) ..."]

    // CR-specific
    responseFormat?: "explain" | "calculate" | "diagram" | "compare" | "cer";
    expectedLength?: "short" | "extended";

    // Shared
    solution: string;
    rationalization: string;
    skillTested: string;        // e.g. "Data interpretation", "Formula application"
    referenceTableHint?: string;// Which ref table entry is relevant
}

/**
 * A complete cluster — stimulus + items + metadata.
 */
export interface ClusterQuestion {
    id: string;
    stimulus: ClusterStimulus;
    items: ClusterItem[];
    totalPoints: number;
    estimatedTime: string;      // e.g. "12-15 minutes"
    difficultyLevel: string;
}

/**
 * The full output from the generation pipeline.
 */
export interface GeneratedCluster {
    cluster: ClusterQuestion;
    metadata: {
        topicsRequested: string[];
        generationModel: string;
        validationPassed: boolean;
        validationIssues: string[];
        equationFirstMode: boolean;
        sourceEquation?: string; // If equation-first, which equation seeded it
    };
}

// ---------------------------------------------------------------------------
//  Generation options passed to the API
// ---------------------------------------------------------------------------

export interface ClusterGenerateOptions {
    topics?: string[];           // Empty = "I'm Feeling Lucky"
    difficulty?: "standard" | "challenging";
    itemCount?: number;          // 5-7 (default 6)
    equationFirst?: boolean;     // Start from a ref table equation
    sourceEquation?: string;     // Specific equation to build from
    theme?: string;              // Optional real-world theme (e.g. "planes", "basketball")
    avoidTheme?: string;         // Optional scenarios to avoid (e.g. "cars", "rollercoasters")
}

// ---------------------------------------------------------------------------
//  NYS Science Standards — one button per standard (for the selector UI)
//  Extracted from Cluster-Info/NYS Science Standards Applied to Physics 2026.pdf
// ---------------------------------------------------------------------------

export interface NYSStandard {
    code: string;        // e.g. "HS-PS2-1"
    shortName: string;   // e.g. "Newton's 2nd Law"
    description: string; // Full standard text
}

export const NYS_STANDARDS: NYSStandard[] = [
    // Forces and Interactions
    { code: "HS-PS2-1", shortName: "Newton's 2nd Law", description: "Analyze data to support the claim that Newton's Second Law describes the relationship among net force, mass, and acceleration." },
    { code: "HS-PS2-2", shortName: "Conservation of Momentum", description: "Use mathematical representations to support the claim that total momentum is conserved when there is no net force." },
    { code: "HS-PS2-3", shortName: "Reducing Force in Collisions", description: "Apply ideas to design a device that minimizes force on an object during a collision." },
    { code: "HS-PS2-4", shortName: "Gravitational & Electrostatic Forces", description: "Use Newton's Law of Gravitation and Coulomb's Law to describe and predict forces between objects." },
    { code: "HS-PS2-5", shortName: "Electric Current & Magnetism", description: "Investigate evidence that electric current produces a magnetic field and a changing magnetic field produces current." },
    // Energy
    { code: "HS-PS3-1", shortName: "Energy Change Calculations", description: "Create a computational model to calculate energy change in one component of a system." },
    { code: "HS-PS3-2", shortName: "KE + PE Models", description: "Develop models to illustrate that macroscopic energy can be accounted for as motion and position energy." },
    { code: "HS-PS3-3", shortName: "Energy Conversion Devices", description: "Design a device that converts one form of energy into another within given constraints." },
    { code: "HS-PS3-4", shortName: "2nd Law of Thermodynamics", description: "Investigate evidence that thermal energy transfer results in more uniform energy distribution (2nd Law)." },
    { code: "HS-PS3-5", shortName: "Energy from Fields", description: "Model two objects interacting through electric or magnetic fields to illustrate forces and energy changes." },
    { code: "HS-PS3-6", shortName: "Ohm's Law", description: "Analyze data to support the claim that Ohm's Law describes the relationship among voltage, current, and resistance." },
    // Waves
    { code: "HS-PS4-1", shortName: "Wave Properties", description: "Use math to support claims about relationships among period, frequency, wavelength, and speed of waves." },
    { code: "HS-PS4-5", shortName: "Photoelectric Effect", description: "Communicate technical information about how the photoelectric effect is used in technologies." },
    { code: "HS-PS4-6", shortName: "EM Wave Technology", description: "Design a solution using electromagnetic wave properties for information transfer." },
    // Nuclear
    { code: "HS-PS1-8", shortName: "Nuclear Processes", description: "Develop models to illustrate changes in nuclear composition and energy released during fission, fusion, and decay." },
    // Engineering
    { code: "HS-ETS1-1", shortName: "Define Engineering Problems", description: "Analyze a major global challenge to specify qualitative and quantitative criteria and constraints." },
    { code: "HS-ETS1-3", shortName: "Engineering Trade-offs", description: "Evaluate a solution to a complex real-world problem based on criteria and trade-offs." },
    // Earth/Space (used in astronomy clusters)
    { code: "HS-ESS1-2", shortName: "Big Bang Evidence", description: "Construct an explanation of the Big Bang theory based on astronomical evidence." },
] as const;

export type NYSStandardCode = typeof NYS_STANDARDS[number]["code"];

/**
 * Common reference table equations — used for equation-first mode.
 * The generator picks one and builds a phenomenon around it.
 */
export const REFERENCE_TABLE_EQUATIONS = [
    { equation: "v = d/t", topic: "Kinematics", name: "Average velocity" },
    { equation: "a = Δv/t", topic: "Kinematics", name: "Acceleration" },
    { equation: "d = v_i·t + ½a·t²", topic: "Kinematics", name: "Displacement" },
    { equation: "v_f² = v_i² + 2a·d", topic: "Kinematics", name: "Final velocity" },
    { equation: "F_net = m·a", topic: "Dynamics (Forces)", name: "Newton's Second Law" },
    { equation: "F_w = m·g", topic: "Dynamics (Forces)", name: "Weight" },
    { equation: "F_f = μ·F_N", topic: "Dynamics (Forces)", name: "Friction" },
    { equation: "p = m·v", topic: "Momentum & Impulse", name: "Momentum" },
    { equation: "J = F·Δt = Δp", topic: "Momentum & Impulse", name: "Impulse" },
    { equation: "F_s = k·x", topic: "Dynamics (Forces)", name: "Hooke's Law" },
    { equation: "a_c = v²/r", topic: "Circular Motion & Gravity", name: "Centripetal acceleration" },
    { equation: "F_g = G·m₁·m₂/r²", topic: "Circular Motion & Gravity", name: "Gravitational force" },
    { equation: "W = F·d·cos(θ)", topic: "Work, Energy & Power", name: "Work" },
    { equation: "KE = ½m·v²", topic: "Work, Energy & Power", name: "Kinetic energy" },
    { equation: "PE = m·g·h", topic: "Work, Energy & Power", name: "Gravitational PE" },
    { equation: "P = W/t", topic: "Work, Energy & Power", name: "Power" },
    { equation: "F_e = k·q₁·q₂/r²", topic: "Electrostatics", name: "Coulomb's Law" },
    { equation: "E = F/q", topic: "Electrostatics", name: "Electric field" },
    { equation: "V = W/q", topic: "Electrostatics", name: "Potential difference" },
    { equation: "I = Δq/t", topic: "Electric Circuits", name: "Current" },
    { equation: "R = V/I", topic: "Electric Circuits", name: "Ohm's Law" },
    { equation: "P = V·I", topic: "Electric Circuits", name: "Electrical power" },
    { equation: "v = f·λ", topic: "Waves", name: "Wave equation" },
    { equation: "T = 1/f", topic: "Waves", name: "Period" },
    { equation: "n = c/v", topic: "Light & Optics", name: "Index of refraction" },
    { equation: "n₁·sin(θ₁) = n₂·sin(θ₂)", topic: "Light & Optics", name: "Snell's Law" },
    { equation: "E = h·f", topic: "Modern Physics", name: "Photon energy" },
    { equation: "E = m·c²", topic: "Modern Physics", name: "Mass-energy equivalence" },
] as const;
