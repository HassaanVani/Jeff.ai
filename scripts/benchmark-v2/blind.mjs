import { randomUUID } from "node:crypto";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  benchmarkRoot,
  parseArgs,
  readJson,
  shuffledLabels,
  validateRun,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
const datasetId = args.dataset;
const track = args.track || "product-default";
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

const minimumRepeats = protocol.publicationGates.minimumRunsPerCandidatePerDataset;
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
const privateDirectory = path.join(benchmarkRoot, "private");
await mkdir(candidateDirectory, { recursive: true });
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
  benchmarkVersion: 2,
  batchId,
  datasetId,
  track,
  createdAt: new Date().toISOString(),
  rubricVersion: "2.0.0",
  taskVersion: "2.0.0",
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
const gradeTemplate = {
  benchmarkVersion: 2,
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
process.stdout.write(`${JSON.stringify({ batchId, candidateCount: candidates.length, excludedFailures: batch.excludedFailures }, null, 2)}\n`);
