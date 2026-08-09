import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { jsPDF } from "jspdf";
import {
  benchmarkRoot,
  hashFiles,
  loadDataset,
  parseArgs,
  resolveSourcePath,
  validateRun,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
const datasetId = args.dataset;
const candidate = args.candidate;
const track = args.track || "product-default";
const repeat = Number(args.repeat || 1);
const modelId = args.model || process.env.GEMINI_PRIMARY_MODEL || "gemini-3.6-flash";

if (!datasetId) throw new Error("--dataset is required");
if (!candidate || !["jeff", "generic-gemini"].includes(candidate)) {
  throw new Error("--candidate must be jeff or generic-gemini");
}
if (track !== "product-default") {
  throw new Error("The equal-budget runner is not implemented yet; publication remains blocked");
}
if (!Number.isInteger(repeat) || repeat < 1) throw new Error("--repeat must be a positive integer");
if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured");

const dataset = await loadDataset(datasetId);
const sourcePaths = dataset.manifest.sourceFiles.map((source) => resolveSourcePath(dataset, source));
const inputHash = await hashFiles(sourcePaths);
const task = await readFile(path.join(benchmarkRoot, "task.md"), "utf8");
const runId = `${datasetId}-${track}-${candidate}-r${repeat}-${randomUUID()}`;
const startedAt = new Date().toISOString();
const outputDirectory = path.join(benchmarkRoot, "runs", datasetId, track);
const outputPath = path.join(outputDirectory, `${runId}.json`);

function markdownAsPdf(text) {
  const document = new jsPDF({ unit: "pt", format: "letter" });
  document.setFont("helvetica", "normal");
  document.setFontSize(9);
  const lines = document.splitTextToSize(text, 500);
  let y = 40;
  for (const line of lines) {
    if (y > 750) {
      document.addPage();
      y = 40;
    }
    document.text(line, 46, y);
    y += 11;
  }
  return Buffer.from(document.output("arraybuffer"));
}

async function sourceParts() {
  const files = [];
  for (let index = 0; index < dataset.manifest.sourceFiles.length; index += 1) {
    const source = dataset.manifest.sourceFiles[index];
    const filePath = sourcePaths[index];
    const original = await readFile(filePath);
    const converted = source.mimeType === "text/markdown" ? markdownAsPdf(original.toString("utf8")) : original;
    const mimeType = source.mimeType === "text/markdown" ? "application/pdf" : source.mimeType;
    files.push({
      name: source.mimeType === "text/markdown" ? `${path.basename(filePath, path.extname(filePath))}.pdf` : path.basename(filePath),
      mimeType,
      base64: converted.toString("base64"),
    });
  }
  return files;
}

const questionSchema = {
  type: Type.OBJECT,
  properties: {
    number: { type: Type.INTEGER },
    points: { type: Type.INTEGER },
    type: { type: Type.STRING },
    question: { type: Type.STRING },
    options: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
    correctAnswer: { type: Type.STRING },
    solution: { type: Type.STRING },
    rationalization: { type: Type.STRING },
    relatedTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ["number", "points", "type", "question", "correctAnswer", "solution", "rationalization", "relatedTopics"],
};

const examSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    instructions: { type: Type.STRING },
    totalPoints: { type: Type.INTEGER },
    timeLimit: { type: Type.STRING },
    questions: { type: Type.ARRAY, items: questionSchema },
  },
  required: ["title", "instructions", "totalPoints", "timeLimit", "questions"],
};

async function post(baseUrl, route, body) {
  const response = await fetch(`${baseUrl}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`${route} failed (${response.status}): ${json.error || "unknown error"}`);
  return json;
}

async function runJeff(files) {
  const baseUrl = args["base-url"] || process.env.JEFF_BENCHMARK_URL || "http://127.0.0.1:3000";
  const guidance = {
    exactQuestionCount: dataset.manifest.knownExamConstraints?.exactQuestionCount,
    topicStructure: dataset.manifest.knownExamConstraints?.topicStructure,
    everyQuestionMultiStep: dataset.manifest.knownExamConstraints?.everyQuestionMultiStep,
    additionalInstructions: dataset.manifest.knownExamConstraints?.additionalInstructions,
  };
  const analysis = await post(baseUrl, "/api/analyze", { files, fastMode: false, guidance });
  const generated = await post(baseUrl, "/api/generate", {
    files,
    fastMode: false,
    analysis: analysis.analysis,
    guidance,
    options: guidance.exactQuestionCount ? { numQuestions: guidance.exactQuestionCount } : undefined,
  });
  if (!analysis.modelExecution?.id || !generated.modelExecution?.id) {
    throw new Error("JEFF did not return verifiable model execution metadata");
  }
  const actualModels = [analysis.modelExecution.id, generated.modelExecution.id];
  return {
    model: {
      provider: "google",
      id: [...new Set(actualModels)].join(" + "),
      settings: {
        workflow: "JEFF analyze + generate",
        calls: 2,
        thinkingLevel: "minimal",
        actualModels,
      },
      identityVerified: true,
    },
    usage: {
      analysis: analysis.modelExecution.usage ?? null,
      generation: generated.modelExecution.usage ?? null,
    },
    exam: generated.exam,
    candidateMetadata: { validation: generated.validation },
  };
}

async function runGenericGemini(files) {
  const constraints = dataset.manifest.knownExamConstraints || {};
  const constraintText = Object.keys(constraints).length > 0
    ? `\nKnown exam constraints supplied by the user:\n${JSON.stringify(constraints)}`
    : "";
  const response = await new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }).models.generateContent({
    model: modelId,
    contents: [{
      role: "user",
      parts: [
        { text: `${task.trim()}${constraintText}` },
        ...files.map((file) => ({ inlineData: { data: file.base64, mimeType: file.mimeType } })),
      ],
    }],
    config: {
      responseMimeType: "application/json",
      responseSchema: examSchema,
      temperature: 0.2,
      maxOutputTokens: 12000,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    },
  });
  if (!response.text) throw new Error("Gemini returned an empty response");
  return {
    model: {
      provider: "google",
      id: modelId,
      settings: { workflow: "one-shot", calls: 1, temperature: 0.2, maxOutputTokens: 12000, thinkingLevel: "minimal" },
      identityVerified: true,
    },
    usage: response.usageMetadata ?? null,
    exam: JSON.parse(response.text),
    candidateMetadata: null,
  };
}

let outcome;
let failure = null;
try {
  const files = await sourceParts();
  outcome = candidate === "jeff" ? await runJeff(files) : await runGenericGemini(files);
} catch (error) {
  failure = {
    name: error instanceof Error ? error.name : "Error",
    message: error instanceof Error ? error.message : String(error),
  };
  outcome = {
    model: {
      provider: "google",
      id: modelId,
      settings: candidate === "jeff"
        ? { workflow: "JEFF analyze + generate", calls: 2, thinkingLevel: "minimal" }
        : { workflow: "one-shot", calls: 1, temperature: 0.2, maxOutputTokens: 12000, thinkingLevel: "minimal" },
      identityVerified: candidate !== "jeff",
    },
    usage: null,
    exam: null,
    candidateMetadata: null,
  };
}

const artifact = {
  benchmarkVersion: 2,
  taskVersion: "2.0.0",
  rubricVersion: "2.0.0",
  runId,
  datasetId,
  track,
  candidate,
  repeat,
  startedAt,
  completedAt: new Date().toISOString(),
  model: outcome.model,
  input: { sha256: inputHash, sourceCount: sourcePaths.length },
  usage: outcome.usage,
  failure,
  exam: outcome.exam,
  candidateMetadata: outcome.candidateMetadata,
};

const validation = validateRun(artifact);
if (!validation.valid) throw new Error(`Run artifact failed validation: ${validation.issues.join("; ")}`);
await mkdir(outputDirectory, { recursive: true });
await writeFile(outputPath, `${JSON.stringify(artifact, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ outputPath, runId, candidate, repeat, failure }, null, 2)}\n`);
if (failure) process.exitCode = 1;
