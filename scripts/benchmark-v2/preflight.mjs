import { readdir } from "node:fs/promises";
import path from "node:path";
import {
  benchmarkRoot,
  hashFiles,
  loadDatasets,
  parseArgs,
  readJson,
  resolveSourcePath,
  validateDataset,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
const protocol = await readJson(path.join(benchmarkRoot, "protocol.json"));
const datasets = await loadDatasets();
const privateRoot = process.env.BENCHMARK_PRIVATE_ROOT || path.join(benchmarkRoot, "private/ocw");
const datasetReports = await Promise.all(datasets.map(async (dataset) => {
  let inputSha256 = null;
  try {
    inputSha256 = await hashFiles(dataset.manifest.sourceFiles.map((source) => resolveSourcePath(dataset, source)));
  } catch {
    // Dataset validation reports the specific missing source file.
  }
  const validation = await validateDataset(dataset, { privateRoot });
  const developmentReady = dataset.manifest.permissions?.internalResearchOnly === true
    && validation.issues.every((issue) => issue === "Dataset is marked development-only");
  return {
    id: dataset.manifest.id,
    course: dataset.manifest.course,
    discipline: dataset.manifest.discipline,
    eligibleForPublication: dataset.manifest.eligibleForPublication === true,
    developmentReady,
    inputSha256,
    ...validation,
  };
}));

let results = [];
try {
  const resultDirectory = path.join(benchmarkRoot, "results");
  const files = (await readdir(resultDirectory)).filter((file) => file.endsWith(".json"));
  results = await Promise.all(files.map((file) => readJson(path.join(resultDirectory, file))));
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}

const eligible = datasetReports.filter((dataset) => dataset.valid && dataset.eligibleForPublication);
const disciplines = new Set(eligible.map((dataset) => dataset.discipline));
const resultPasses = (datasetId, track) => results.some((result) => {
  if (result.datasetId !== datasetId || result.track !== track) return false;
  const trackConfig = protocol.tracks[track];
  const candidateMap = new Map(result.candidates?.map((candidate) => [candidate.candidate, candidate]));
  return result.graderCount >= protocol.publicationGates.minimumIndependentGraders
    && new Set(result.graderFamilies).size >= protocol.publicationGates.minimumGraderFamilies
    && trackConfig.requiredCandidates.every((candidate) => (
      candidateMap.get(candidate)?.runCount >= protocol.publicationGates.minimumRunsPerCandidatePerDataset
    ));
});
const trackComplete = (track) => eligible.length >= protocol.publicationGates.minimumEligibleDatasets
  && eligible.every((dataset) => resultPasses(dataset.id, track));
const gradingComplete = eligible.length >= protocol.publicationGates.minimumEligibleDatasets
  && Object.keys(protocol.tracks).every((track) => trackComplete(track));
const gates = [
  {
    id: "eligible-datasets",
    passed: eligible.length >= protocol.publicationGates.minimumEligibleDatasets,
    actual: eligible.length,
    required: protocol.publicationGates.minimumEligibleDatasets,
  },
  {
    id: "disciplines",
    passed: disciplines.size >= protocol.publicationGates.minimumDisciplines,
    actual: disciplines.size,
    required: protocol.publicationGates.minimumDisciplines,
  },
  {
    id: "product-default-track",
    passed: trackComplete("product-default"),
    actual: `${eligible.filter((dataset) => resultPasses(dataset.id, "product-default")).length} datasets complete`,
    required: "complete",
  },
  {
    id: "equal-budget-track",
    passed: trackComplete("equal-budget"),
    actual: `${eligible.filter((dataset) => resultPasses(dataset.id, "equal-budget")).length} datasets complete`,
    required: "complete",
  },
  {
    id: "independent-grading",
    passed: gradingComplete,
    actual: gradingComplete ? "complete" : "incomplete",
    required: `${protocol.publicationGates.minimumIndependentGraders} graders across ${protocol.publicationGates.minimumGraderFamilies} families`,
  },
];

const report = {
  benchmarkVersion: protocol.benchmarkVersion,
  checkedAt: new Date().toISOString(),
  readyToPublish: gates.every((gate) => gate.passed),
  apiCallsMade: 0,
  datasetReports,
  gates,
};

if (args.json) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
  process.stdout.write(`Benchmark ${String(protocol.benchmarkVersion).padStart(3, "0")} preflight\n`);
  process.stdout.write(`Publication status: ${report.readyToPublish ? "READY" : "NOT READY"}\n`);
  process.stdout.write(`API calls made: 0\n\n`);
  for (const dataset of datasetReports) {
    const status = dataset.valid ? "PASS" : dataset.developmentReady ? "DEV READY" : "BLOCKED";
    process.stdout.write(`${status} ${dataset.id} (${dataset.course})\n`);
    if (dataset.inputSha256) process.stdout.write(`  input sha256: ${dataset.inputSha256}\n`);
    for (const issue of dataset.issues) process.stdout.write(`  - ${issue}\n`);
  }
  process.stdout.write(`\nPublication gates\n`);
  for (const gate of gates) {
    process.stdout.write(`${gate.passed ? "PASS" : "BLOCKED"} ${gate.id}: ${gate.actual} / ${gate.required}\n`);
  }
}

if (args.strict && !report.readyToPublish) process.exitCode = 1;
