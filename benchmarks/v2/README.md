# JEFF Benchmark 002

Benchmark 002 is a reproducible evaluation harness for measuring whether JEFF improves held-out exam fidelity across instructors and courses.

It is intentionally fail-closed. A ranking cannot be published unless every gate in `protocol.json` passes.

## Current status

The harness is implemented, but the repository does not yet contain enough eligible datasets to run a publishable benchmark. The Physics 120 materials are registered as a development fixture because the complete held-out exam is unavailable and its source packet does not represent the target exam's full mixed format.

## Commands

- `npm run benchmark:v2:preflight` reports readiness without spending model tokens.
- `npm run benchmark:v2:preflight:strict` exits unsuccessfully unless publication gates pass.
- `npm run benchmark:v2:acquire -- --all --include-targets --acknowledge-ocw-license` downloads and hashes the internal OCW development suite.
- `npm run benchmark:v2:run -- --dataset <id> --candidate <jeff|generic-gemini|llama-3.1-8b-instruct|deepseek-r1-distill-llama-8b> --repeat <n>` generates one recorded candidate run.
- `npm run benchmark:v2:import -- --dataset <id> --candidate generic-chatgpt --repeat <n> --artifact <path>` validates and records a run made outside this repository.
- `npm run benchmark:v2:blind -- --dataset <id> --track product-default` creates a randomized grading batch.
- `npm run benchmark:v2:blind -- --dataset <id> --track product-default --development` creates a clearly non-publishable one-run grading packet for shakedowns.
- `npm run benchmark:v2:grade:validate -- --batch <batch-id> --grade <path>` checks one blinded grade submission before aggregation.
- `npm run benchmark:v2:aggregate -- --batch <batch-id>` validates graders and calculates blinded aggregate results.

Generation never reads held-out files. Dataset manifests separate generator-visible sources from grader-only targets.

Each grading packet is self-contained under the ignored `batches` directory. It includes anonymous candidate exams, the frozen rubric and instructions, generator-visible sources, held-out exam and solutions, and an empty grade template. The identity key remains in the separate ignored `private` directory. Development packets are marked `eligibleForPublication: false` and cannot be mistaken for formal evidence.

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

The current five-course core roster is JEFF and generic Gemini. Meta Llama 3.1 8B Instruct Q4_K_M and DeepSeek R1 Distill Llama 8B Q4_K_M are registered supplemental candidates for the Accounting development fixture. ChatGPT remains a registered deferred candidate so it can be added later without rewriting or rerunning the completed blinded core comparison.

Supplemental and deferred candidates enter a formal blinded batch only after they independently meet the same repeat requirement as the core candidates. A one-run local shakedown is retained as development evidence, not promoted into a publishable leaderboard.

Local candidates run sequentially through Ollama. Their adapter extracts text from each registered PDF with `pdf-parse`, preserves document names and roles, and records extraction coverage, exact Ollama model digest, quantization, context, seed, and token counts in every artifact. Install these exact tags before running them:

```sh
ollama pull llama3.1:8b-instruct-q4_K_M
ollama pull hf.co/lm-kit/deepseek-r1-distill-llama-8b-gguf:Q4_K_M
```

## OCW development suite

Five MIT OpenCourseWare assessment windows are registered as a repeatable development suite. Downloaded sources live under the ignored `cache` directory. Target exams and solutions live under the ignored private root and are never read by generation scripts.

The suite is not eligible for marketing claims. MIT OCW uses the CC BY-NC-SA 4.0 license, the targets are public enough to create model-memorization risk, and commercial-use permission has not been established. The committed manifests and artifact locks preserve attribution, URLs, and hashes without redistributing the course materials.
