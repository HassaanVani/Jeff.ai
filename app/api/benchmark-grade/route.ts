import { access, open, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  buildHumanGradeSubmission,
  HUMAN_GRADE_FILENAME,
  isSafeBatchId,
  validateHumanGradeRequest,
  type BenchmarkRubric,
} from "@/lib/benchmark-human-grading";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface BatchFile {
  benchmarkVersion: number;
  batchId: string;
  datasetId: string;
  track: string;
  rubricVersion: string;
  candidates: Array<{ label: string; filename: string }>;
}

const batchesRoot = path.join(process.cwd(), "benchmarks", "v3", "batches");

function localOnly(): NextResponse | null {
  if (process.env.NODE_ENV === "production" && process.env.BENCHMARK_GRADING_ENABLED !== "true") {
    return NextResponse.json({ error: "The blind grader is available only in the local benchmark workspace." }, { status: 404 });
  }
  return null;
}

function resolveBatchDirectory(batchId: string): string | null {
  if (!isSafeBatchId(batchId)) return null;
  const directory = path.resolve(batchesRoot, batchId);
  return directory.startsWith(`${path.resolve(batchesRoot)}${path.sep}`) ? directory : null;
}

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function gradeExists(batchDirectory: string): Promise<boolean> {
  try {
    await access(path.join(batchDirectory, HUMAN_GRADE_FILENAME));
    return true;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const restricted = localOnly();
  if (restricted) return restricted;

  const batchId = new URL(request.url).searchParams.get("batch") || "";
  const batchDirectory = resolveBatchDirectory(batchId);
  if (!batchDirectory) return NextResponse.json({ error: "Invalid batch ID." }, { status: 400 });

  try {
    const batch = await readJson<BatchFile>(path.join(batchDirectory, "batch.json"));
    if (batch.batchId !== batchId) throw new Error("Batch metadata does not match the requested directory.");
    const rubric = await readJson<BenchmarkRubric>(path.join(batchDirectory, "rubric.json"));
    const instructions = await readFile(path.join(batchDirectory, "grader-instructions.md"), "utf8");
    const candidates = await Promise.all(batch.candidates.map(async ({ label, filename }) => {
      const safeFilename = path.basename(filename);
      if (safeFilename !== filename || !safeFilename.endsWith(".json")) throw new Error("Unsafe candidate filename.");
      const candidate = await readJson<{ label: string; exam: unknown }>(path.join(batchDirectory, "candidates", safeFilename));
      if (candidate.label !== label) throw new Error("Candidate label mismatch.");
      return candidate;
    }));
    const sourceDirectory = path.join(batchDirectory, "reference", "sources");
    const sources = (await readdir(sourceDirectory))
      .filter((filename) => filename.toLowerCase().endsWith(".pdf"))
      .sort()
      .map((filename) => ({
        id: `sources/${filename}`,
        label: filename.replace(/^\d+-/, "").replace(/\.pdf$/i, "").replaceAll("-", " "),
      }));

    return NextResponse.json({
      batch: {
        benchmarkVersion: batch.benchmarkVersion,
        batchId: batch.batchId,
        datasetId: batch.datasetId,
        track: batch.track,
        rubricVersion: batch.rubricVersion,
      },
      rubric,
      instructions,
      candidates,
      references: [
        { id: "held-out-exam.pdf", label: "Held-out exam" },
        { id: "held-out-solutions.pdf", label: "Held-out solutions" },
        ...sources,
      ],
      alreadySubmitted: await gradeExists(batchDirectory),
      outputFilename: HUMAN_GRADE_FILENAME,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to load the grading batch.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

export async function POST(request: Request) {
  const restricted = localOnly();
  if (restricted) return restricted;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The submission is not valid JSON." }, { status: 400 });
  }

  const batchId = typeof body === "object" && body && "batchId" in body && typeof body.batchId === "string"
    ? body.batchId
    : "";
  const batchDirectory = resolveBatchDirectory(batchId);
  if (!batchDirectory) return NextResponse.json({ error: "Invalid batch ID." }, { status: 400 });

  try {
    const batch = await readJson<BatchFile>(path.join(batchDirectory, "batch.json"));
    const rubric = await readJson<BenchmarkRubric>(path.join(batchDirectory, "rubric.json"));
    const validation = validateHumanGradeRequest(body, batch, rubric);
    if (!validation.valid || !validation.request) {
      return NextResponse.json({ error: "The grade is incomplete.", issues: validation.issues }, { status: 400 });
    }

    const submission = buildHumanGradeSubmission(validation.request, batch);
    const outputPath = path.join(/* turbopackIgnore: true */ batchDirectory, HUMAN_GRADE_FILENAME);
    const handle = await open(/* turbopackIgnore: true */ outputPath, "wx");
    try {
      await handle.writeFile(`${JSON.stringify(submission, null, 2)}\n`, "utf8");
    } finally {
      await handle.close();
    }

    return NextResponse.json({ saved: true, filename: HUMAN_GRADE_FILENAME });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? error.code : null;
    if (code === "EEXIST") {
      return NextResponse.json({ error: "A human grade has already been submitted for this pilot." }, { status: 409 });
    }
    const message = error instanceof Error ? error.message : "Unable to save the grade.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
