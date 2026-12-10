import { mkdir, readFile, writeFile } from "node:fs/promises";
import { jsPDF } from "jspdf";
import { getModelHierarchy } from "../lib/gemini/config.mjs";

const baseUrl = process.env.JEFF_BENCHMARK_URL || "http://127.0.0.1:3000";
const packet = await readFile(new URL("../benchmarks/source-packet.md", import.meta.url), "utf8");

function packetAsPdfBase64(text) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const lines = doc.splitTextToSize(text, 500);
  let y = 40;
  for (const line of lines) {
    if (y > 750) {
      doc.addPage();
      y = 40;
    }
    doc.text(line, 46, y);
    y += 11;
  }
  return Buffer.from(doc.output("arraybuffer")).toString("base64");
}

async function post(path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(`${path} failed (${response.status}): ${json.error || "unknown error"}`);
  }
  return json;
}

const file = {
  name: "physics-120-source-packet.pdf",
  mimeType: "application/pdf",
  base64: packetAsPdfBase64(packet),
};

const startedAt = new Date().toISOString();
const analysisResponse = await post("/api/analyze", { files: [file], fastMode: true });
const cappedAnalysis = { ...analysisResponse.analysis, detectedQuestionCount: 8 };
const generationResponse = await post("/api/generate", {
  files: [file],
  fastMode: true,
  analysis: cappedAnalysis,
  options: {
    numQuestions: 8,
    examTitle: "Physics 120 Predicted Practice Final",
    timeLimit: "120 minutes",
  },
});

const artifact = {
  startedAt,
  completedAt: new Date().toISOString(),
  workflow: "JEFF analyze + generate",
  model: generationResponse.modelExecution?.id || getModelHierarchy()[0],
  callCount: 2,
  analysis: cappedAnalysis,
  validation: generationResponse.validation,
  exam: generationResponse.exam,
};

const outputUrl = new URL("../benchmarks/raw/jeff.json", import.meta.url);
await mkdir(new URL("../benchmarks/raw/", import.meta.url), { recursive: true });
await writeFile(outputUrl, `${JSON.stringify(artifact, null, 2)}\n`, "utf8");
process.stdout.write(JSON.stringify({
  saved: outputUrl.pathname,
  model: artifact.model,
  callCount: artifact.callCount,
  questionCount: artifact.exam.questions.length,
  validation: artifact.validation,
}));
