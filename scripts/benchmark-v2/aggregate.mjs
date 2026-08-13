import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  benchmarkRoot,
  confidenceInterval95,
  familyBalancedMean,
  isGradeSubmissionFilename,
  mean,
  parseArgs,
  readJson,
  roundMetric,
  sampleStandardDeviation,
  validateGradeSubmission,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
const batchId = args.batch;
if (!batchId) throw new Error("--batch is required");

const protocol = await readJson(path.join(benchmarkRoot, "protocol.json"));
const rubric = await readJson(path.join(benchmarkRoot, "rubric.json"));
const batchDirectory = path.join(benchmarkRoot, "batches", batchId);
const batch = await readJson(path.join(batchDirectory, "batch.json"));
const identity = await readJson(path.join(benchmarkRoot, "private", `${batchId}-identity.json`));
const gradeFiles = (await readdir(batchDirectory))
  .filter(isGradeSubmissionFilename)
  .sort();
const graders = await Promise.all(gradeFiles.map((file) => readJson(path.join(batchDirectory, file))));

if (graders.length < protocol.publicationGates.minimumIndependentGraders) {
  throw new Error(`${graders.length} graders supplied; ${protocol.publicationGates.minimumIndependentGraders} required`);
}
const families = new Set(graders.map((grade) => grade.grader?.family).filter(Boolean));
if (families.size < protocol.publicationGates.minimumGraderFamilies) {
  throw new Error(`${families.size} grader families supplied; ${protocol.publicationGates.minimumGraderFamilies} required`);
}
const graderIds = graders.map((grade) => grade.grader?.id).filter(Boolean);
if (new Set(graderIds).size !== graders.length) {
  throw new Error("Every grade file must have a distinct, non-empty grader ID");
}
for (const grader of graders) {
  const validation = validateGradeSubmission(grader, batch, rubric);
  if (!validation.valid) throw new Error(`${grader.grader?.id || "unknown"}: ${validation.issues.join("; ")}`);
}

const expectedLabels = new Set(batch.candidates.map((candidate) => candidate.label));
const totalsByLabel = Object.fromEntries([...expectedLabels].map((label) => [label, []]));
const criteriaByLabel = Object.fromEntries([...expectedLabels].map((label) => [
  label,
  Object.fromEntries(rubric.criteria.map((criterion) => [criterion.id, []])),
]));

for (const grader of graders) {
  const submittedLabels = new Set(grader.grades?.map((grade) => grade.label));
  if (grader.grades?.length !== expectedLabels.size
    || submittedLabels.size !== expectedLabels.size
    || [...expectedLabels].some((label) => !submittedLabels.has(label))) {
    throw new Error(`Grader ${grader.grader.id} did not score every candidate exactly once`);
  }
  for (const grade of grader.grades) {
    let total = 0;
    for (const criterion of rubric.criteria) {
      const value = grade.criteria?.[criterion.id];
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > criterion.maxPoints) {
        throw new Error(`${grader.grader.id} supplied an invalid ${criterion.id} score for ${grade.label}`);
      }
      if (!grade.rationales?.[criterion.id]?.trim()) {
        throw new Error(`${grader.grader.id} omitted the ${criterion.id} rationale for ${grade.label}`);
      }
      criteriaByLabel[grade.label][criterion.id].push(value);
      total += value;
    }
    totalsByLabel[grade.label].push(total);
  }
}

const runScores = Object.entries(totalsByLabel).map(([label, totals]) => {
  const graderScores = graders.map((grader) => {
    const grade = grader.grades.find((entry) => entry.label === label);
    return {
      graderId: grader.grader.id,
      graderFamily: grader.grader.family,
      total: rubric.criteria.reduce((sum, criterion) => sum + grade.criteria[criterion.id], 0),
      criteria: grade.criteria,
      rationales: grade.rationales,
    };
  });
  const familyTotals = Object.fromEntries([...families].sort().map((family) => [
    family,
    roundMetric(mean(graderScores.filter((score) => score.graderFamily === family).map((score) => score.total))),
  ]));
  return {
    label,
    runId: identity.identities[label].runId,
    candidate: identity.identities[label].candidate,
    repeat: identity.identities[label].repeat,
    meanTotal: roundMetric(familyBalancedMean(graderScores.map((score) => ({ family: score.graderFamily, value: score.total })))),
    unweightedGraderMeanTotal: roundMetric(mean(totals)),
    familyTotals,
    graderScores,
    criteria: Object.fromEntries(Object.keys(criteriaByLabel[label]).map((criterion) => [
      criterion,
      roundMetric(familyBalancedMean(graderScores.map((score) => ({
        family: score.graderFamily,
        value: score.criteria[criterion],
      })))),
    ])),
  };
});

const candidateNames = [...new Set(runScores.map((run) => run.candidate))].sort();
const candidates = candidateNames.map((candidate) => {
  const runs = runScores.filter((run) => run.candidate === candidate);
  const totals = runs.map((run) => run.meanTotal);
  const interval = confidenceInterval95(totals);
  return {
    candidate,
    runCount: runs.length,
    mean: roundMetric(mean(totals)),
    standardDeviation: roundMetric(sampleStandardDeviation(totals)),
    confidenceInterval95: interval ? { low: roundMetric(interval.low), high: roundMetric(interval.high) } : null,
    runs,
  };
});

const result = {
  benchmarkVersion: protocol.benchmarkVersion,
  batchId,
  datasetId: batch.datasetId,
  track: batch.track,
  aggregatedAt: new Date().toISOString(),
  aggregation: {
    weighting: "equal-grader-family",
    note: "Each grader family contributes equal weight; passes within a family are averaged first.",
  },
  graderCount: graders.length,
  graderFamilies: [...families].sort(),
  recordedAttempts: batch.recordedAttempts,
  excludedFailures: batch.excludedFailures,
  attemptsByCandidate: batch.attemptsByCandidate,
  candidates,
  readyToPublish: false,
  publicationNote: "A batch result remains private until every cross-dataset publication gate passes.",
};
const outputDirectory = path.join(benchmarkRoot, "results");
await mkdir(outputDirectory, { recursive: true });
await writeFile(path.join(outputDirectory, `${batchId}.json`), `${JSON.stringify(result, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
