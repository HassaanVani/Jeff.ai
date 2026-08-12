import type { Metadata } from "next";
import BlindGrader from "./BlindGrader";

export const metadata: Metadata = {
  title: "Blind grading workspace | Benchmark 003",
  robots: { index: false, follow: false },
};

const PILOT_BATCH = "linear-algebra-exam-3-product-default-2026-08-11-3fa94d67";

export default async function BlindGradePage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string | string[] }>;
}) {
  const query = await searchParams;
  const requestedBatch = Array.isArray(query.batch) ? query.batch[0] : query.batch;
  return <BlindGrader batchId={requestedBatch || PILOT_BATCH} />;
}
