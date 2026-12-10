import { mkdir, readFile, writeFile } from "node:fs/promises";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { getGeminiApiVersion, getGeminiSamplingConfig, getModelHierarchy } from "../lib/gemini/config.mjs";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

const [prompt, packet] = await Promise.all([
  readFile(new URL("../benchmarks/generic-prompt.md", import.meta.url), "utf8"),
  readFile(new URL("../benchmarks/source-packet.md", import.meta.url), "utf8"),
]);

const questionSchema = {
  type: Type.OBJECT,
  properties: {
    number: { type: Type.INTEGER },
    points: { type: Type.INTEGER },
    type: { type: Type.STRING },
    question: { type: Type.STRING },
    solution: { type: Type.STRING },
    rationalization: { type: Type.STRING },
    relatedTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["number", "points", "type", "question", "solution", "rationalization", "relatedTopics"],
};

const responseSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    instructions: { type: Type.STRING },
    totalPoints: { type: Type.INTEGER },
    timeLimit: { type: Type.STRING },
    questions: { type: Type.ARRAY, minItems: 8, maxItems: 8, items: questionSchema },
  },
  required: ["title", "instructions", "totalPoints", "timeLimit", "questions"],
};

const startedAt = new Date().toISOString();
const [model] = getModelHierarchy();
const response = await new GoogleGenAI({ apiKey, apiVersion: getGeminiApiVersion(model) }).models.generateContent({
  model,
  contents: [{ role: "user", parts: [{ text: `${prompt}\n\n${packet}` }] }],
  config: {
    responseMimeType: "application/json",
    responseSchema,
    ...getGeminiSamplingConfig(model, 0.2),
    thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    maxOutputTokens: 8000,
  },
});

if (!response.text) throw new Error("Gemini returned an empty response");

const artifact = {
  startedAt,
  completedAt: new Date().toISOString(),
  model: response.modelVersion || model,
  usageMetadata: response.usageMetadata ?? null,
  exam: JSON.parse(response.text),
};

const outputUrl = new URL("../benchmarks/raw/generic-gemini.json", import.meta.url);
await mkdir(new URL("../benchmarks/raw/", import.meta.url), { recursive: true });
await writeFile(outputUrl, `${JSON.stringify(artifact, null, 2)}\n`, "utf8");

process.stdout.write(JSON.stringify({
  saved: outputUrl.pathname,
  model: artifact.model,
  usageMetadata: artifact.usageMetadata,
}));
