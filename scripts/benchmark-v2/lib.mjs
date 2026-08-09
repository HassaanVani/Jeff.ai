import { createHash, randomInt } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export const repoRoot = path.resolve(import.meta.dirname, "../..");
export const benchmarkRoot = path.join(repoRoot, "benchmarks/v2");

export async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

export function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (!value.startsWith("--")) continue;
    const key = value.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
}

async function findFilesNamed(directory, filename) {
  const entries = await readdir(directory, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    const child = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await findFilesNamed(child, filename));
    if (entry.isFile() && entry.name === filename) found.push(child);
  }
  return found;
}

export async function loadDatasets() {
  const manifests = await findFilesNamed(path.join(benchmarkRoot, "datasets"), "manifest.json");
  return Promise.all(manifests.sort().map(async (manifestPath) => ({
    manifestPath,
    directory: path.dirname(manifestPath),
    manifest: await readJson(manifestPath),
  })));
}

export async function loadDataset(datasetId) {
  const datasets = await loadDatasets();
  const dataset = datasets.find((entry) => entry.manifest.id === datasetId);
  if (!dataset) throw new Error(`Unknown dataset: ${datasetId}`);
  return dataset;
}

export function resolveSourcePath(dataset, source) {
  return path.resolve(dataset.directory, source.path);
}

export function resolvePrivateHeldOutPath(dataset, privateRoot) {
  const declaredPath = dataset.manifest.heldOut?.privateExamPath;
  if (!declaredPath || !privateRoot) return null;
  return path.resolve(privateRoot, declaredPath);
}

export async function hashFiles(filePaths) {
  const digest = createHash("sha256");
  for (const filePath of [...filePaths].sort()) {
    digest.update(path.basename(filePath));
    digest.update(await readFile(filePath));
  }
  return digest.digest("hex");
}

export async function validateDataset(dataset, { privateRoot } = {}) {
  const issues = [];
  const manifest = dataset.manifest;
  if (!manifest.id || !manifest.course || !manifest.discipline || !manifest.instructorPseudonym) {
    issues.push("Missing dataset identity fields");
  }
  if (!Array.isArray(manifest.sourceFiles) || manifest.sourceFiles.length === 0) {
    issues.push("No generator-visible source files");
  } else {
    for (const source of manifest.sourceFiles) {
      try {
        await readFile(resolveSourcePath(dataset, source));
      } catch {
        issues.push(`Missing source file: ${source.path}`);
      }
    }
  }
  if (!manifest.heldOut?.complete) issues.push("Held-out exam is not marked complete");
  if (!manifest.heldOut?.privateExamPath) issues.push("No private held-out exam path declared");
  const heldOutPath = resolvePrivateHeldOutPath(dataset, privateRoot);
  if (manifest.heldOut?.privateExamPath && !privateRoot) {
    issues.push("BENCHMARK_PRIVATE_ROOT is not configured");
  } else if (heldOutPath) {
    try {
      await readFile(heldOutPath);
    } catch {
      issues.push("Private held-out exam file is unavailable");
    }
  }
  if (!manifest.permissions?.privateEvaluationAllowed) {
    issues.push("Private evaluation permission is not recorded");
  }
  if (!manifest.eligibleForPublication) issues.push("Dataset is marked development-only");
  return { valid: issues.length === 0, issues };
}

export function validateExam(exam) {
  const issues = [];
  if (!exam || typeof exam !== "object") return { valid: false, issues: ["Missing exam object"] };
  if (!Array.isArray(exam.questions) || exam.questions.length === 0) issues.push("Exam has no questions");
  if (Array.isArray(exam.questions)) {
    const numbers = exam.questions.map((question) => question.number);
    if (new Set(numbers).size !== numbers.length) issues.push("Exam has duplicate question numbers");
    for (const question of exam.questions) {
      if (!question.question || !question.solution) issues.push(`Question ${question.number ?? "?"} is incomplete`);
    }
  }
  return { valid: issues.length === 0, issues };
}

export function validateRun(run, { requireVerifiedModel = false } = {}) {
  const issues = [];
  for (const field of ["benchmarkVersion", "runId", "datasetId", "track", "candidate", "repeat", "startedAt", "completedAt"]) {
    if (run?.[field] === undefined || run?.[field] === null || run?.[field] === "") issues.push(`Missing run field: ${field}`);
  }
  if (!run?.model?.provider || !run?.model?.id) issues.push("Model identity is not recorded");
  if (!run?.model?.settings || typeof run.model.settings !== "object") issues.push("Inference settings are not recorded");
  if (requireVerifiedModel && run?.model?.identityVerified !== true) {
    issues.push("Exact model identity is not verified");
  }
  if (!run?.input?.sha256) issues.push("Input hash is not recorded");
  if (run?.failure) {
    if (!run.failure.message) issues.push("Failure is missing a message");
  } else {
    issues.push(...validateExam(run?.exam).issues);
  }
  return { valid: issues.length === 0, issues };
}

export function mean(values) {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function sampleStandardDeviation(values) {
  if (values.length < 2) return null;
  const average = mean(values);
  const variance = values.reduce((sum, value) => sum + ((value - average) ** 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function confidenceInterval95(values) {
  const average = mean(values);
  const deviation = sampleStandardDeviation(values);
  if (average === null || deviation === null) return null;
  const margin = 1.96 * deviation / Math.sqrt(values.length);
  return { low: average - margin, high: average + margin };
}

export function shuffledLabels(count) {
  const words = ["Alder", "Birch", "Cedar", "Dune", "Ember", "Flint", "Grove", "Harbor", "Ivory", "Juniper", "Kite", "Linen"];
  if (count > words.length) throw new Error(`A grading batch supports at most ${words.length} runs`);
  const labels = words.slice(0, count);
  for (let index = labels.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [labels[index], labels[swap]] = [labels[swap], labels[index]];
  }
  return labels;
}

export function roundMetric(value) {
  return value === null ? null : Math.round(value * 100) / 100;
}
