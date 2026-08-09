import path from "node:path";
import {
  benchmarkRoot,
  parseArgs,
  readJson,
  validateGradeSubmission,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
const batchId = args.batch;
const gradePath = args.grade ? path.resolve(args.grade) : null;
if (!batchId) throw new Error("--batch is required");
if (!gradePath) throw new Error("--grade is required");

const batchDirectory = path.join(benchmarkRoot, "batches", batchId);
const batch = await readJson(path.join(batchDirectory, "batch.json"));
const rubric = await readJson(path.join(batchDirectory, "rubric.json"));
const submission = await readJson(gradePath);
const validation = validateGradeSubmission(submission, batch, rubric);

if (!validation.valid) {
  process.stderr.write(`Invalid grade submission:\n${validation.issues.map((issue) => `- ${issue}`).join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${JSON.stringify({
    valid: true,
    batchId,
    graderId: submission.grader.id,
    graderFamily: submission.grader.family,
    candidatesScored: submission.grades.length,
  }, null, 2)}\n`);
}
