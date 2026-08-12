import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { isSafeBatchId } from "@/lib/benchmark-human-grading";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const batchesRoot = path.join(process.cwd(), "benchmarks", "v3", "batches");

function isAllowedReference(value: string): boolean {
  return value === "held-out-exam.pdf"
    || value === "held-out-solutions.pdf"
    || /^sources\/[a-zA-Z0-9][a-zA-Z0-9._-]*\.pdf$/.test(value);
}

export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production" && process.env.BENCHMARK_GRADING_ENABLED !== "true") {
    return new NextResponse(null, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const batchId = searchParams.get("batch") || "";
  const reference = searchParams.get("reference") || "";
  if (!isSafeBatchId(batchId) || !isAllowedReference(reference)) {
    return NextResponse.json({ error: "Invalid reference request." }, { status: 400 });
  }

  const batchDirectory = path.resolve(batchesRoot, batchId);
  const filePath = path.resolve(batchDirectory, "reference", reference);
  const referenceRoot = path.resolve(batchDirectory, "reference");
  if (!filePath.startsWith(`${referenceRoot}${path.sep}`)) {
    return NextResponse.json({ error: "Invalid reference path." }, { status: 400 });
  }

  try {
    const file = await readFile(filePath);
    return new NextResponse(file, {
      headers: {
        "Cache-Control": "no-store",
        "Content-Disposition": `inline; filename="${path.basename(reference)}"`,
        "Content-Type": "application/pdf",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Reference file not found." }, { status: 404 });
  }
}
