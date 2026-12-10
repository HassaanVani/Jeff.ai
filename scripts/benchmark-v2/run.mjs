import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { jsPDF } from "jspdf";
import { PDFParse } from "pdf-parse";
import { getGeminiApiVersion, getGeminiSamplingConfig, getModelHierarchy } from "../../lib/gemini/config.mjs";
import {
  benchmarkRoot,
  benchmarkVersion,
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
const [defaultGeminiModel] = getModelHierarchy();
const candidateModels = {
  "generic-gemini": defaultGeminiModel,
  "llama-3.1-8b-instruct": process.env.BENCHMARK_LLAMA_MODEL || "llama3.1:8b-instruct-q4_K_M",
  "deepseek-r1-distill-llama-8b": process.env.BENCHMARK_DEEPSEEK_MODEL
    || "hf.co/lm-kit/deepseek-r1-distill-llama-8b-gguf:Q4_K_M",
};
const supportedCandidates = ["jeff", ...Object.keys(candidateModels)];
const modelId = args.model || candidateModels[candidate] || defaultGeminiModel;

if (!datasetId) throw new Error("--dataset is required");
if (!candidate || !supportedCandidates.includes(candidate)) {
  throw new Error(`--candidate must be one of: ${supportedCandidates.join(", ")}`);
}
if (track !== "product-default") {
  throw new Error("The equal-budget runner is not implemented yet; publication remains blocked");
}
if (!Number.isInteger(repeat) || repeat < 1) throw new Error("--repeat must be a positive integer");
if (["jeff", "generic-gemini"].includes(candidate) && !process.env.GEMINI_API_KEY) {
  throw new Error("GEMINI_API_KEY is not configured");
}

const dataset = await loadDataset(datasetId);
const sourcePaths = dataset.manifest.sourceFiles.map((source) => resolveSourcePath(dataset, source));
const inputHash = await hashFiles(sourcePaths);
const task = await readFile(path.join(benchmarkRoot, "task.md"), "utf8");
const protocol = JSON.parse(await readFile(path.join(benchmarkRoot, "protocol.json"), "utf8"));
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
      role: source.role || "auto",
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

const localExamSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: { type: "string" },
    instructions: { type: "string" },
    totalPoints: { type: "integer" },
    timeLimit: { type: "string" },
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          number: { type: "integer" },
          points: { type: "integer" },
          type: { type: "string" },
          question: { type: "string" },
          options: { anyOf: [{ type: "array", items: { type: "string" } }, { type: "null" }] },
          correctAnswer: { type: "string" },
          solution: { type: "string" },
          rationalization: { type: "string" },
          relatedTopics: { type: "array", items: { type: "string" } },
        },
        required: [
          "number", "points", "type", "question", "options", "correctAnswer",
          "solution", "rationalization", "relatedTopics",
        ],
      },
    },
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
    options: {
      numQuestions: guidance.exactQuestionCount,
      totalPoints: dataset.manifest.knownExamConstraints?.totalPoints,
      timeLimit: dataset.manifest.knownExamConstraints?.timeLimitMinutes
        ? `${dataset.manifest.knownExamConstraints.timeLimitMinutes} minutes`
        : undefined,
    },
  });
  const generationExecutions = generated.modelExecutions?.length
    ? generated.modelExecutions
    : generated.modelExecution ? [generated.modelExecution] : [];
  if (!analysis.modelExecution?.id || generationExecutions.some((execution) => !execution.id) || generationExecutions.length === 0) {
    throw new Error("JEFF did not return verifiable model execution metadata");
  }
  const actualModels = [analysis.modelExecution.id, ...generationExecutions.map((execution) => execution.id)];
  return {
    model: {
      provider: "google",
      id: [...new Set(actualModels)].join(" + "),
      settings: {
        workflow: "JEFF analyze + generate",
        calls: 1 + generationExecutions.length,
        thinkingLevel: "minimal generation, low verification and repair",
        actualModels,
      },
      identityVerified: true,
    },
    usage: {
      analysis: analysis.modelExecution.usage ?? null,
      generation: generationExecutions.map((execution, index) => ({
        call: index + 1,
        model: execution.id,
        usage: execution.usage ?? null,
      })),
    },
    exam: generated.exam,
    candidateMetadata: {
      validation: generated.validation,
      blueprint: generated.blueprint,
      compilerTrace: generated.trace,
    },
  };
}

async function runGenericGemini(files) {
  const constraints = dataset.manifest.knownExamConstraints || {};
  const constraintText = Object.keys(constraints).length > 0
    ? `\nKnown exam constraints supplied by the user:\n${JSON.stringify(constraints)}`
    : "";
  const samplingConfig = getGeminiSamplingConfig(modelId, 0.2);
  const response = await new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: getGeminiApiVersion(modelId),
  }).models.generateContent({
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
      ...samplingConfig,
      maxOutputTokens: 12000,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });
  if (!response.text) throw new Error("Gemini returned an empty response");
  return {
    model: {
      provider: "google",
      id: modelId,
      settings: { workflow: "one-shot", calls: 1, ...samplingConfig, maxOutputTokens: 12000, thinkingLevel: "low" },
      identityVerified: true,
    },
    usage: response.usageMetadata ?? null,
    exam: JSON.parse(response.text),
    candidateMetadata: null,
  };
}

async function extractSourceText() {
  const sections = [];
  const extraction = [];
  for (let index = 0; index < dataset.manifest.sourceFiles.length; index += 1) {
    const source = dataset.manifest.sourceFiles[index];
    const filePath = sourcePaths[index];
    let text;
    if (source.mimeType === "text/markdown" || source.mimeType === "text/plain") {
      text = await readFile(filePath, "utf8");
    } else if (source.mimeType === "application/pdf") {
      const parser = new PDFParse({ data: await readFile(filePath) });
      try {
        text = (await parser.getText()).text || "";
      } finally {
        await parser.destroy();
      }
    } else {
      throw new Error(`Local candidates do not support source type ${source.mimeType}`);
    }
    const cleaned = text.trim();
    extraction.push({
      name: path.basename(filePath),
      role: source.role,
      characters: cleaned.length,
      empty: cleaned.length === 0,
    });
    sections.push(`\n===== ${path.basename(filePath)} | role: ${source.role} =====\n${cleaned}`);
  }
  return { text: sections.join("\n"), extraction };
}

async function ollamaModelIdentity(baseUrl, name) {
  const response = await fetch(`${baseUrl}/api/tags`);
  if (!response.ok) throw new Error(`Ollama model inventory failed (${response.status})`);
  const inventory = await response.json();
  const model = inventory.models?.find((entry) => entry.name === name || entry.model === name);
  if (!model?.digest) throw new Error(`Ollama model is not installed: ${name}`);
  return model;
}

async function readOllamaStream(response) {
  if (!response.body) throw new Error("Ollama returned no response body");
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  let finalChunk = null;
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const parsed = JSON.parse(line);
      if (parsed.error) throw new Error(`Ollama generation failed: ${parsed.error}`);
      content += parsed.message?.content || "";
      if (parsed.done) finalChunk = parsed;
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) {
    const parsed = JSON.parse(buffer);
    if (parsed.error) throw new Error(`Ollama generation failed: ${parsed.error}`);
    content += parsed.message?.content || "";
    if (parsed.done) finalChunk = parsed;
  }
  if (!finalChunk) throw new Error("Ollama stream ended without a completion record");
  return { ...finalChunk, content };
}

async function runLocalModel() {
  const baseUrl = args["ollama-url"] || process.env.OLLAMA_HOST || "http://127.0.0.1:11434";
  const modelIdentity = await ollamaModelIdentity(baseUrl, modelId);
  const constraints = dataset.manifest.knownExamConstraints || {};
  const { text: sourceText, extraction } = await extractSourceText();
  const prompt = [
    task.trim(),
    `Known exam constraints supplied by the user:\n${JSON.stringify(constraints)}`,
    "Return only the requested exam object. Use the source filenames and roles to distinguish notes, assessments, and solutions.",
    `Extracted source materials:\n${sourceText}`,
  ].join("\n\n");
  const settings = {
    workflow: "one-shot local text adapter",
    calls: 1,
    temperature: 0.2,
    seed: repeat,
    contextTokens: 32768,
    maxOutputTokens: 12000,
    quantization: "Q4_K_M",
    configuredTag: modelId,
    modelDigest: modelIdentity.digest,
    sourceAdapter: "pdf-parse text extraction",
  };
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: modelId,
      stream: true,
      format: localExamSchema,
      messages: [{ role: "user", content: prompt }],
      options: {
        temperature: settings.temperature,
        seed: settings.seed,
        num_ctx: settings.contextTokens,
        num_predict: settings.maxOutputTokens,
      },
      keep_alive: 0,
    }),
  });
  if (!response.ok) {
    const json = await response.json();
    throw new Error(`Ollama generation failed (${response.status}): ${json.error || "unknown error"}`);
  }
  const json = await readOllamaStream(response);
  if (!json.content) throw new Error("Ollama returned an empty response");
  return {
    model: {
      provider: "ollama",
      id: `${modelId}@${modelIdentity.digest}`,
      settings,
      identityVerified: true,
    },
    usage: {
      promptTokens: json.prompt_eval_count ?? null,
      outputTokens: json.eval_count ?? null,
      totalDurationNanoseconds: json.total_duration ?? null,
      loadDurationNanoseconds: json.load_duration ?? null,
    },
    exam: JSON.parse(json.content),
    candidateMetadata: { extraction },
  };
}

let outcome;
let failure = null;
try {
  const files = await sourceParts();
  if (candidate === "jeff") outcome = await runJeff(files);
  else if (candidate === "generic-gemini") outcome = await runGenericGemini(files);
  else outcome = await runLocalModel();
} catch (error) {
  failure = {
    name: error instanceof Error ? error.name : "Error",
    message: error instanceof Error ? error.message : String(error),
  };
  outcome = {
    model: {
      provider: ["jeff", "generic-gemini"].includes(candidate) ? "google" : "ollama",
      id: modelId,
      settings: candidate === "jeff"
        ? { workflow: "JEFF analyze + generate", calls: 2, thinkingLevel: "minimal" }
        : candidate === "generic-gemini"
          ? { workflow: "one-shot", calls: 1, temperature: 0.2, maxOutputTokens: 12000, thinkingLevel: "minimal" }
          : { workflow: "one-shot local text adapter", calls: 1, temperature: 0.2, seed: repeat, contextTokens: 32768, maxOutputTokens: 12000 },
      identityVerified: candidate === "generic-gemini",
    },
    usage: null,
    exam: null,
    candidateMetadata: null,
  };
}

const artifact = {
  benchmarkVersion,
  taskVersion: protocol.taskVersion,
  rubricVersion: protocol.rubricVersion,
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
