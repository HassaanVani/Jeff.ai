import { SchemaType } from "@google/generative-ai";

// ---------------------------------------------------------------------------
//  Gemini responseSchema for cluster generation
//  Guarantees valid JSON output — no repair code needed.
// ---------------------------------------------------------------------------

export const CLUSTER_SCHEMA = {
    type: SchemaType.OBJECT,
    properties: {
        id: {
            type: SchemaType.STRING,
            description: "Unique identifier for this cluster",
        },
        stimulus: {
            type: SchemaType.OBJECT,
            description: "The shared phenomenon/scenario anchoring the cluster",
            properties: {
                title: {
                    type: SchemaType.STRING,
                    description:
                        "Short, descriptive title for the phenomenon (e.g. 'Bungee Jumping', 'Solar Panel Efficiency')",
                },
                phenomenon: {
                    type: SchemaType.STRING,
                    description:
                        "1-3 paragraph real-world scenario providing context for all items. Must include specific numerical values, conditions, or observations that items can reference.",
                },
                dataElements: {
                    type: SchemaType.ARRAY,
                    description:
                        "Tables, graphs, diagrams described in text. Descriptions must be specific enough to be searchable/reproducible.",
                    items: {
                        type: SchemaType.OBJECT,
                        properties: {
                            type: {
                                type: SchemaType.STRING,
                                description:
                                    "One of: table, graph, diagram, passage, equation",
                            },
                            label: {
                                type: SchemaType.STRING,
                                description:
                                    "Caption/label (e.g. 'Table 1: Position vs. Time Data')",
                            },
                            content: {
                                type: SchemaType.STRING,
                                description:
                                    "The data itself (for tables: rows/columns as text) or a detailed, googlable description (for diagrams)",
                            },
                        },
                        required: ["type", "label", "content"],
                    },
                },
                physicsTopics: {
                    type: SchemaType.ARRAY,
                    items: { type: SchemaType.STRING },
                    description:
                        "Primary physics topics tested (e.g. ['Kinematics', 'Energy'])",
                },
                nyssStandards: {
                    type: SchemaType.ARRAY,
                    items: { type: SchemaType.STRING },
                    description:
                        "Aligned NYS Science Learning Standards codes",
                },
            },
            required: [
                "title",
                "phenomenon",
                "dataElements",
                "physicsTopics",
                "nyssStandards",
            ],
        },
        items: {
            type: SchemaType.ARRAY,
            description:
                "5-7 interconnected questions progressing from comprehension → analysis → synthesis",
            items: {
                type: SchemaType.OBJECT,
                properties: {
                    number: {
                        type: SchemaType.INTEGER,
                        description: "Sequential item number within the cluster",
                    },
                    type: {
                        type: SchemaType.STRING,
                        description:
                            "One of: multiple-choice, constructed-response",
                    },
                    points: {
                        type: SchemaType.INTEGER,
                        description: "1 for MC, 2-3 for CR",
                    },
                    question: { type: SchemaType.STRING },
                    options: {
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                        description:
                            "Exactly 4 options for MC items, formatted as '(1) ...', '(2) ...', '(3) ...', '(4) ...'. Empty array for CR.",
                        nullable: true,
                    },
                    responseFormat: {
                        type: SchemaType.STRING,
                        description:
                            "For CR items: one of explain, calculate, diagram, compare, cer. Null for MC.",
                        nullable: true,
                    },
                    expectedLength: {
                        type: SchemaType.STRING,
                        description:
                            "For CR items: short (1-2 sentences) or extended (full paragraph). Null for MC.",
                        nullable: true,
                    },
                    solution: {
                        type: SchemaType.STRING,
                        description:
                            "Complete solution including work shown for calculations",
                    },
                    rationalization: {
                        type: SchemaType.STRING,
                        description:
                            "Why this answer is correct and why common wrong answers are wrong",
                    },
                    skillTested: {
                        type: SchemaType.STRING,
                        description:
                            "The specific skill being assessed (e.g. 'Data interpretation', 'Formula application', 'CER reasoning')",
                    },
                    referenceTableHint: {
                        type: SchemaType.STRING,
                        description:
                            "Which reference table entry is relevant, if any",
                        nullable: true,
                    },
                },
                required: [
                    "number",
                    "type",
                    "points",
                    "question",
                    "solution",
                    "rationalization",
                    "skillTested",
                ],
            },
        },
        totalPoints: {
            type: SchemaType.INTEGER,
            description: "Sum of all item points (typically 8-12)",
        },
        estimatedTime: {
            type: SchemaType.STRING,
            description:
                "Estimated completion time (e.g. '12-15 minutes')",
        },
        difficultyLevel: {
            type: SchemaType.STRING,
            description: "Overall difficulty: standard or challenging",
        },
    },
    required: [
        "id",
        "stimulus",
        "items",
        "totalPoints",
        "estimatedTime",
        "difficultyLevel",
    ],
};
