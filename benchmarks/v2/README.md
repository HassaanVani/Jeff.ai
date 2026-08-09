# JEFF Benchmark 002

Benchmark 002 is a reproducible evaluation harness for measuring whether JEFF improves held-out exam fidelity across instructors and courses.

It is intentionally fail-closed. A ranking cannot be published unless every gate in `protocol.json` passes.

## Current status

The harness is implemented, but the repository does not yet contain enough eligible datasets to run a publishable benchmark. The Physics 120 materials are registered as a development fixture because the complete held-out exam is unavailable and its source packet does not represent the target exam's full mixed format.

## Commands

- `npm run benchmark:v2:preflight` reports readiness without spending model tokens.
- `npm run benchmark:v2:preflight:strict` exits unsuccessfully unless publication gates pass.
- `npm run benchmark:v2:run -- --dataset <id> --candidate <jeff|generic-gemini> --repeat <n>` generates one recorded candidate run.
- `npm run benchmark:v2:import -- --dataset <id> --candidate generic-chatgpt --repeat <n> --artifact <path>` validates and records a run made outside this repository.
- `npm run benchmark:v2:blind -- --dataset <id> --track product-default` creates a randomized grading batch.
- `npm run benchmark:v2:aggregate -- --batch <batch-id>` validates graders and calculates blinded aggregate results.

Generation never reads held-out files. Dataset manifests separate generator-visible sources from grader-only targets.

External artifacts must include the exact input hash, task and rubric versions, provider, model ID, inference settings, timestamps, usage when available, and the generated exam. This lets an OpenAI baseline be recorded without putting an OpenAI key in JEFF's environment. See `external-run.example.json` for the accepted shape.

## Required dataset shape

Each publishable dataset needs:

- raw source files that a student could realistically upload;
- at least one prior instructor exam or representative assessment in those sources;
- a complete grader-only held-out exam;
- a held-out profile describing its format and known metadata;
- course, discipline, and instructor pseudonym identifiers;
- explicit permission to use the materials for private evaluation.

Do not commit private held-out exams. Set `BENCHMARK_PRIVATE_ROOT` to a local directory containing the paths declared under `heldOut.privateExamPath`.

## Fairness tracks

### Product default

Every candidate receives identical raw files and the same short task. Each product uses its normal workflow. This measures the experience a user actually gets.

### Equal budget

Candidates receive the same raw input representation, model-call limit, and output-token budget. This isolates workflow quality from extra inference spend.

Both tracks are required for publication.
