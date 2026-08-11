import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  benchmarkRoot,
  benchmarkVersion,
  loadDataset,
  loadDatasets,
  parseArgs,
} from "./lib.mjs";

const args = parseArgs(process.argv.slice(2));
if (!args.dataset && !args.all) throw new Error("Use --dataset <id> or --all");
if (!args["acknowledge-ocw-license"]) {
  throw new Error("Review MIT OCW's CC BY-NC-SA terms, then pass --acknowledge-ocw-license");
}

const cacheRoot = path.join(benchmarkRoot, "cache");
const privateRoot = path.resolve(
  args["private-root"] || process.env.BENCHMARK_PRIVATE_ROOT || path.join(benchmarkRoot, "private/ocw"),
);
const datasets = args.all ? await loadDatasets() : [await loadDataset(args.dataset)];
const ocwDatasets = datasets.filter((dataset) => dataset.manifest.acquisition?.provider === "mit-ocw");
if (ocwDatasets.length === 0) throw new Error("No MIT OCW datasets matched");

function decodeHtml(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&#x2F;", "/")
    .replaceAll("\\u0026", "&");
}

async function fetchChecked(url) {
  const response = await fetch(url, {
    headers: { "user-agent": "JEFF-Benchmark-002/1.0 (internal research acquisition)" },
    redirect: "follow",
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response;
}

async function resolvePdfUrl(resourcePage) {
  const resourceUrl = new URL(resourcePage);
  if (!["ocw.mit.edu", "www.ocw.mit.edu"].includes(resourceUrl.hostname)) {
    throw new Error(`Unsupported acquisition host: ${resourceUrl.hostname}`);
  }
  const response = await fetchChecked(resourcePage);
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/pdf") || response.url.toLowerCase().includes(".pdf")) {
    return response.url;
  }
  const html = await response.text();
  const matches = [...html.matchAll(/href=["']([^"']+\.pdf(?:\?[^"']*)?)["']/gi)]
    .map((match) => new URL(decodeHtml(match[1]), response.url).href);
  const preferred = matches.find((url) => url.includes("ocw.mit.edu/courses/")) || matches[0];
  if (!preferred) throw new Error(`No PDF download link found on ${resourcePage}`);
  if (!["ocw.mit.edu", "www.ocw.mit.edu"].includes(new URL(preferred).hostname)) {
    throw new Error(`PDF resolved outside MIT OCW: ${preferred}`);
  }
  return preferred;
}

async function downloadArtifact(dataset, artifact, scope) {
  if (!artifact.localFile || path.basename(artifact.localFile) !== artifact.localFile) {
    throw new Error(`${artifact.id} has an unsafe local filename`);
  }
  const resolvedUrl = await resolvePdfUrl(artifact.resourcePage);
  const response = await fetchChecked(resolvedUrl);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== "%PDF-") {
    throw new Error(`${artifact.id} did not resolve to a PDF`);
  }
  const outputRoot = scope === "source"
    ? path.join(cacheRoot, dataset.manifest.id, "sources")
    : path.join(privateRoot, dataset.manifest.id, "targets");
  const outputPath = path.join(outputRoot, artifact.localFile);
  await mkdir(outputRoot, { recursive: true });
  await writeFile(outputPath, bytes);
  return {
    id: artifact.id,
    scope,
    localFile: artifact.localFile,
    resourcePage: artifact.resourcePage,
    resolvedUrl,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

for (const dataset of ocwDatasets) {
  const sourceArtifacts = dataset.manifest.acquisition.sources || [];
  const targetArtifacts = args["include-targets"] ? dataset.manifest.acquisition.targets || [] : [];
  const artifacts = [];
  for (const artifact of sourceArtifacts) {
    artifacts.push(await downloadArtifact(dataset, artifact, "source"));
  }
  for (const artifact of targetArtifacts) {
    artifacts.push(await downloadArtifact(dataset, artifact, "target"));
  }
  const lock = {
    benchmarkVersion,
    datasetId: dataset.manifest.id,
    license: dataset.manifest.acquisition.license,
    targetsDownloaded: targetArtifacts.length > 0,
    artifacts,
  };
  await writeFile(
    path.join(dataset.directory, "artifacts.lock.json"),
    `${JSON.stringify(lock, null, 2)}\n`,
    "utf8",
  );
  process.stdout.write(`${dataset.manifest.id}: ${artifacts.length} artifacts acquired\n`);
}

process.stdout.write(`Source cache: ${cacheRoot}\n`);
if (args["include-targets"]) process.stdout.write(`Private target root: ${privateRoot}\n`);
