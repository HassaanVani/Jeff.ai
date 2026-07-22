import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomInt } from "node:crypto";

const root = new URL("../benchmarks/", import.meta.url);
const sources = [
  ["jeff", "raw/jeff.json"],
  ["generic-gemini", "raw/generic-gemini.json"],
  ["generic-chatgpt", "raw/chatgpt.json"],
];
const labels = ["Cedar", "Quartz", "Orbit"];

for (let i = labels.length - 1; i > 0; i -= 1) {
  const j = randomInt(i + 1);
  [labels[i], labels[j]] = [labels[j], labels[i]];
}

const outputDir = new URL("blinded/", root);
await mkdir(outputDir, { recursive: true });
const key = {};

for (let i = 0; i < sources.length; i += 1) {
  const [source, path] = sources[i];
  const raw = JSON.parse(await readFile(new URL(path, root), "utf8"));
  const exam = raw.exam ?? raw;
  if (!Array.isArray(exam.questions) || exam.questions.length !== 8) {
    throw new Error(`${source} did not return exactly eight questions`);
  }
  const label = labels[i];
  key[label] = source;
  await writeFile(
    new URL(`candidate-${label.toLowerCase()}.json`, outputDir),
    `${JSON.stringify({ candidate: label, exam }, null, 2)}\n`,
    "utf8",
  );
}

await writeFile(new URL("blind-key.json", root), `${JSON.stringify(key, null, 2)}\n`, "utf8");
process.stdout.write(JSON.stringify({ candidates: [...labels].sort(), count: labels.length }));

