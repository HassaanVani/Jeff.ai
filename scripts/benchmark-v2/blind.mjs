import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  benchmarkRoot,
  loadDataset,
  parseArgs,
  readJson,
  resolvePrivateHeldOutPath,
  resolveSourcePath,
  shuffledLabels,
  validateRun,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
const datasetId = args.dataset;
const track = args.track || "product-default";
const development = args.development === true;
if (!datasetId) throw new Error("--dataset is required");

const protocol = await readJson(path.join(benchmarkRoot, "protocol.json"));
const trackConfig = protocol.tracks[track];
if (!trackConfig) throw new Error(`Unknown track: ${track}`);
const runDirectory = path.join(benchmarkRoot, "runs", datasetId, track);
const runFiles = (await readdir(runDirectory)).filter((file) => file.endsWith(".json")).sort();
const runs = await Promise.all(runFiles.map((file) => readJson(path.join(runDirectory, file))));

for (const run of runs) {
  const validation = validateRun(run, { requireVerifiedModel: true });
  if (!validation.valid) throw new Error(`${run.runId || "Unknown run"}: ${validation.issues.join("; ")}`);
  if (run.datasetId !== datasetId || run.track !== track) {
    throw new Error(`${run.runId}: run identity does not match its dataset and track directory`);
  }
}

const minimumRepeats = development ? 1 : protocol.publicationGates.minimumRunsPerCandidatePerDataset;
for (const candidate of trackConfig.requiredCandidates) {
  const attempts = runs.filter((run) => run.candidate === candidate);
  const successfulRepeats = new Set(attempts.filter((run) => !run.failure).map((run) => run.repeat));
  if (successfulRepeats.size < minimumRepeats) {
    throw new Error(`${candidate} has ${successfulRepeats.size} successful unique repeats; ${minimumRepeats} required`);
  }
}

const optionalCandidates = [
  ...(trackConfig.supplementalCandidates || []),
  ...(trackConfig.deferredCandidates || []),
];
const includedCandidates = [
  ...trackConfig.requiredCandidates,
  ...optionalCandidates.filter((candidate) => {
    const successfulRepeats = new Set(
      runs.filter((run) => run.candidate === candidate && !run.failure).map((run) => run.repeat),
    );
    return successfulRepeats.size >= minimumRepeats;
  }),
];
const successfulRuns = runs.filter((run) => !run.failure && includedCandidates.includes(run.candidate));
const labels = shuffledLabels(successfulRuns.length);
const batchId = args.batch || `${datasetId}-${track}-${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}`;
const batchDirectory = path.join(benchmarkRoot, "batches", batchId);
const candidateDirectory = path.join(batchDirectory, "candidates");
const referenceDirectory = path.join(batchDirectory, "reference");
const referenceSourceDirectory = path.join(referenceDirectory, "sources");
const privateDirectory = path.join(benchmarkRoot, "private");
await mkdir(candidateDirectory, { recursive: true });
await mkdir(referenceSourceDirectory, { recursive: true });
await mkdir(privateDirectory, { recursive: true });

const identityKey = {};
const candidates = [];
for (let index = 0; index < successfulRuns.length; index += 1) {
  const run = successfulRuns[index];
  const label = labels[index];
  const filename = `candidate-${label.toLowerCase()}.json`;
  identityKey[label] = {
    runId: run.runId,
    candidate: run.candidate,
    repeat: run.repeat,
  };
  candidates.push({ label, filename });
  await writeFile(
    path.join(candidateDirectory, filename),
    `${JSON.stringify({ label, exam: run.exam }, null, 2)}\n`,
    "utf8",
  );
}

const batch = {
  benchmarkVersion: protocol.benchmarkVersion,
  batchId,
  datasetId,
  track,
  createdAt: new Date().toISOString(),
  mode: development ? "development" : "formal",
  eligibleForPublication: !development,
  rubricVersion: protocol.rubricVersion,
  taskVersion: protocol.taskVersion,
  candidates,
  recordedAttempts: runs.length,
  excludedFailures: runs.filter((run) => run.failure).length,
  attemptsByCandidate: Object.fromEntries(includedCandidates.map((candidate) => {
    const attempts = runs.filter((run) => run.candidate === candidate);
    return [candidate, {
      recorded: attempts.length,
      successful: attempts.filter((run) => !run.failure).length,
      failed: attempts.filter((run) => run.failure).length,
    }];
  })),
  identityKeyOpened: false,
};
await writeFile(path.join(batchDirectory, "batch.json"), `${JSON.stringify(batch, null, 2)}\n`, "utf8");
await writeFile(
  path.join(privateDirectory, `${batchId}-identity.json`),
  `${JSON.stringify({ batchId, identities: identityKey }, null, 2)}\n`,
  "utf8",
);

const rubric = await readJson(path.join(benchmarkRoot, "rubric.json"));
const dataset = await loadDataset(datasetId);
const privateRoot = path.resolve(
  args["private-root"] || process.env.BENCHMARK_PRIVATE_ROOT || path.join(benchmarkRoot, "private/ocw"),
);
const heldOutExamPath = resolvePrivateHeldOutPath(dataset, privateRoot);
if (!heldOutExamPath) throw new Error("A held-out exam is required to create a grading packet");
await copyFile(heldOutExamPath, path.join(referenceDirectory, "held-out-exam.pdf"));
if (dataset.manifest.heldOut?.privateSolutionPath) {
  await copyFile(
    path.resolve(privateRoot, dataset.manifest.heldOut.privateSolutionPath),
    path.join(referenceDirectory, "held-out-solutions.pdf"),
  );
}
for (let index = 0; index < dataset.manifest.sourceFiles.length; index += 1) {
  const source = dataset.manifest.sourceFiles[index];
  const sourceName = `${String(index + 1).padStart(2, "0")}-${path.basename(source.path)}`;
  await copyFile(resolveSourcePath(dataset, source), path.join(referenceSourceDirectory, sourceName));
}
await copyFile(path.join(benchmarkRoot, "rubric.json"), path.join(batchDirectory, "rubric.json"));
await copyFile(path.join(benchmarkRoot, "grader-instructions.md"), path.join(batchDirectory, "grader-instructions.md"));
const gradeTemplate = {
  benchmarkVersion: protocol.benchmarkVersion,
  batchId,
  grader: { id: "replace-me", family: "replace-me", independent: true },
  identityKeySeen: false,
  grades: candidates.map(({ label }) => ({
    label,
    criteria: Object.fromEntries(rubric.criteria.map((criterion) => [criterion.id, null])),
    rationales: Object.fromEntries(rubric.criteria.map((criterion) => [criterion.id, ""])),
  })),
};
await writeFile(path.join(batchDirectory, "grade-template.json"), `${JSON.stringify(gradeTemplate, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({
  batchId,
  mode: batch.mode,
  candidateCount: candidates.length,
  excludedFailures: batch.excludedFailures,
  packetDirectory: batchDirectory,
}, null, 2)}\n`);
