import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  benchmarkRoot,
  hashFiles,
  loadDataset,
  parseArgs,
  readJson,
  resolveSourcePath,
  validateRun,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
const datasetId = args.dataset;
const candidate = args.candidate;
const track = args.track || "product-default";
const repeat = Number(args.repeat || 1);
const artifactPath = args.artifact ? path.resolve(args.artifact) : null;

if (!datasetId) throw new Error("--dataset is required");
if (!candidate) throw new Error("--candidate is required");
if (!artifactPath) throw new Error("--artifact is required");
if (!Number.isInteger(repeat) || repeat < 1) throw new Error("--repeat must be a positive integer");

const protocol = await readJson(path.join(benchmarkRoot, "protocol.json"));
const trackConfig = protocol.tracks[track];
if (!trackConfig) throw new Error(`Unknown track: ${track}`);
const registeredCandidates = [
  ...trackConfig.requiredCandidates,
  ...(trackConfig.supplementalCandidates || []),
  ...(trackConfig.deferredCandidates || []),
];
if (!registeredCandidates.includes(candidate)) {
  throw new Error(`${candidate} is not a registered candidate for ${track}`);
}

const dataset = await loadDataset(datasetId);
const sourcePaths = dataset.manifest.sourceFiles.map((source) => resolveSourcePath(dataset, source));
const expectedInputHash = await hashFiles(sourcePaths);
const external = await readJson(artifactPath);

if (external.benchmarkVersion !== protocol.benchmarkVersion) {
  throw new Error(`Expected benchmark version ${protocol.benchmarkVersion}`);
}
if (external.taskVersion !== protocol.taskVersion || external.rubricVersion !== protocol.rubricVersion) {
  throw new Error("External run used a different task or rubric version");
}
if (external.inputSha256 !== expectedInputHash) {
  throw new Error("External run input hash does not match the registered dataset sources");
}
if (external.model?.identityVerified !== true) {
  throw new Error("External run must affirm exact model identity with model.identityVerified=true");
}

const runId = `${datasetId}-${track}-${candidate}-r${repeat}-${randomUUID()}`;
const run = {
  benchmarkVersion: protocol.benchmarkVersion,
  taskVersion: protocol.taskVersion,
  rubricVersion: protocol.rubricVersion,
  runId,
  datasetId,
  track,
  candidate,
  repeat,
  startedAt: external.startedAt,
  completedAt: external.completedAt,
  model: external.model,
  input: { sha256: expectedInputHash, sourceCount: sourcePaths.length },
  usage: external.usage ?? null,
  failure: external.failure ?? null,
  exam: external.exam ?? null,
  candidateMetadata: {
    imported: true,
    sourceArtifact: path.basename(artifactPath),
  },
};

const validation = validateRun(run);
if (!validation.valid) throw new Error(`Imported run failed validation: ${validation.issues.join("; ")}`);

const outputDirectory = path.join(benchmarkRoot, "runs", datasetId, track);
const outputPath = path.join(outputDirectory, `${runId}.json`);
await mkdir(outputDirectory, { recursive: true });
await writeFile(outputPath, `${JSON.stringify(run, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ outputPath, runId, candidate, repeat }, null, 2)}\n`);
