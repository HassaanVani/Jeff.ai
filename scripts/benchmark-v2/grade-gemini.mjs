import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { getGeminiApiVersion, getGeminiSamplingConfig, getModelHierarchy } from "../../lib/gemini/config.mjs";
import { benchmarkRoot, parseArgs, readJson, validateGradeSubmission } from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
const batchId = args.batch;
if (!batchId) throw new Error("--batch is required");
if (!/^[a-z0-9-]+$/i.test(batchId)) throw new Error("--batch contains unsafe characters");
if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");
const graderId = args["grader-id"] || "independent-gemini-pilot-001";
if (!/^[a-z0-9-]+$/i.test(graderId)) throw new Error("--grader-id contains unsafe characters");
const outputFilename = args.output || "grade-independent-gemini.json";
if (!/^grade-[a-z0-9-]+\.json$/i.test(outputFilename)) throw new Error("--output must be a safe grade-*.json filename");
const candidateOrder = args.order || "forward";
if (!["forward", "reverse"].includes(candidateOrder)) throw new Error("--order must be forward or reverse");

const batchDirectory = path.join(benchmarkRoot, "batches", batchId);
const batch = await readJson(path.join(batchDirectory, "batch.json"));
const rubric = await readJson(path.join(batchDirectory, "rubric.json"));
const instructions = await readFile(path.join(batchDirectory, "grader-instructions.md"), "utf8");
const candidateDirectory = path.join(batchDirectory, "candidates");
const referenceDirectory = path.join(batchDirectory, "reference");
const sourceDirectory = path.join(referenceDirectory, "sources");
const candidateFiles = (await readdir(candidateDirectory)).filter((file) => file.endsWith(".json")).sort();
if (candidateOrder === "reverse") candidateFiles.reverse();
const sourceFiles = (await readdir(sourceDirectory)).filter((file) => file.endsWith(".pdf")).sort();
const referenceFiles = (await readdir(referenceDirectory)).filter((file) => file.endsWith(".pdf")).sort();
const candidateTexts = await Promise.all(candidateFiles.map(async (file) => ({
  file,
  text: await readFile(path.join(candidateDirectory, file), "utf8"),
})));

const criterionProperties = Object.fromEntries(rubric.criteria.map((criterion) => [
  criterion.id,
  { type: Type.NUMBER },
]));
const rationaleProperties = Object.fromEntries(rubric.criteria.map((criterion) => [
  criterion.id,
  { type: Type.STRING },
]));
const responseSchema = {
  type: Type.OBJECT,
  properties: {
    grades: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          criteria: {
            type: Type.OBJECT,
            properties: criterionProperties,
            required: rubric.criteria.map((criterion) => criterion.id),
          },
          rationales: {
            type: Type.OBJECT,
            properties: rationaleProperties,
            required: rubric.criteria.map((criterion) => criterion.id),
          },
        },
        required: ["label", "criteria", "rationales"],
      },
    },
  },
  required: ["grades"],
};

const prompt = `${instructions}

You are an independent grader for a blinded benchmark batch.

Hard boundaries:
- Candidate identities are unavailable. Do not infer them.
- Use only the attached batch materials.
- Grade every anonymous label exactly once.
- Score each criterion within its declared maximum.
- Give a concrete evidence-specific rationale for every score.
- Check solution correctness independently rather than trusting fluent prose.
- Keep topic and format fidelity distinct from originality.

FROZEN RUBRIC:
${JSON.stringify(rubric, null, 2)}

ANONYMOUS CANDIDATES:
${candidateTexts.map(({ file, text }) => `FILE: ${file}\n${text}`).join("\n\n")}`;

const parts = [{ text: prompt }];
for (const file of sourceFiles) {
  parts.push({ text: `GENERATOR-VISIBLE SOURCE: ${file}` });
  parts.push({ inlineData: { data: (await readFile(path.join(sourceDirectory, file))).toString("base64"), mimeType: "application/pdf" } });
}
for (const file of referenceFiles) {
  parts.push({ text: `GRADER-ONLY HELD-OUT REFERENCE: ${file}` });
  parts.push({ inlineData: { data: (await readFile(path.join(referenceDirectory, file))).toString("base64"), mimeType: "application/pdf" } });
}

const model = args.model || process.env.GEMINI_GRADER_MODEL || getModelHierarchy()[0];
const startedAt = new Date().toISOString();
const response = await new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: getGeminiApiVersion(model),
}).models.generateContent({
  model,
  contents: [{ role: "user", parts }],
  config: {
    responseMimeType: "application/json",
    responseSchema,
    ...getGeminiSamplingConfig(model, 0.1),
    maxOutputTokens: 8000,
    thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
  },
});
if (!response.text) throw new Error("Gemini returned an empty grading response");
const parsed = JSON.parse(response.text);
const submission = {
  benchmarkVersion: batch.benchmarkVersion,
  batchId,
  grader: { id: graderId, family: "google-gemini", independent: true },
  identityKeySeen: false,
  grades: parsed.grades,
};
const validation = validateGradeSubmission(submission, batch, rubric);
if (!validation.valid) throw new Error(`Gemini grade failed validation: ${validation.issues.join("; ")}`);

const outputPath = path.join(batchDirectory, outputFilename);
const metadataPath = path.join(batchDirectory, outputFilename.replace(/\.json$/i, ".metadata.json"));
await writeFile(outputPath, `${JSON.stringify(submission, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
await writeFile(metadataPath, `${JSON.stringify({
  batchId,
  graderId: submission.grader.id,
  provider: "google",
  model,
  startedAt,
  completedAt: new Date().toISOString(),
  usage: response.usageMetadata ?? null,
  candidateOrder,
}, null, 2)}\n`, { encoding: "utf8", flag: "wx" });

const totals = submission.grades.map((grade) => ({
  label: grade.label,
  total: rubric.criteria.reduce((sum, criterion) => sum + grade.criteria[criterion.id], 0),
}));
process.stdout.write(`${JSON.stringify({ outputPath, metadataPath, model, totals, usage: response.usageMetadata ?? null }, null, 2)}\n`);
