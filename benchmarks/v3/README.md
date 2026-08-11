# JEFF Benchmark 003

Benchmark 003 is the sealed evaluation suite for JEFF 2.0. It replaces Benchmark 002 as the active research protocol. Benchmark 002 remains development evidence because its held-out materials and identity keys were opened during iteration.

## What changed

- Five new held-out assessment windows across four disciplines.
- Explicit document roles are passed to JEFF.
- JEFF run artifacts include the inferred blueprint and compiler trace.
- The frozen rubric predates all Benchmark 003 generation.
- Failed generations remain recorded and cannot disappear from the denominator.
- Held-out PDFs are downloaded to an ignored private directory and are never read by generation.

## Commands

- `npm run benchmark:v3:acquire -- --all --include-targets --acknowledge-ocw-license`
- `npm run benchmark:v3:preflight`
- `npm run benchmark:v3:run -- --dataset <id> --candidate <jeff|generic-gemini> --repeat <n>`
- `npm run benchmark:v3:blind -- --dataset <id> --track product-default`
- `npm run benchmark:v3:grade:validate -- --batch <batch-id> --grade <path>`
- `npm run benchmark:v3:aggregate -- --batch <batch-id>`

The shared engine lives under `scripts/benchmark-v2`; `JEFF_BENCHMARK_SUITE=v3` selects this suite. No API call occurs during acquisition or preflight.

## Seal and limitations

The committed manifests and artifact locks identify every source and target by URL, byte count, and SHA-256 hash. Target files stay outside version control. Do not extract, render, or open them before a blinded grading packet is assigned to an independent grader.

MIT OpenCourseWare materials are licensed CC BY-NC-SA 4.0. Benchmark 003 is internal research only. Public targets may also appear in model training data. Its results cannot independently support commercial marketing claims.
