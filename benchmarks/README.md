# JEFF blinded benchmark

> Benchmark 001 is an archived pilot under reassessment. Its single-run ranking is not considered decisive evidence. See [reassessment-2026-08.md](./reassessment-2026-08.md) for the audit and Benchmark 002 protocol.

This directory contains the reproducible evidence behind `/benchmark`.

## Pilot design

- **Task:** Generate an eight-question Physics II practice final, including worked solutions.
- **Source packet:** Eight instructor-authored review problems in `source-packet.md`.
- **Held-out target:** A separate 23-question practice final (15 multiple-choice and 8 free-response questions). The generators never receive it.
- **Candidates:** JEFF's two-stage analyze/generate workflow, a one-shot generic Gemini prompt, and the same one-shot prompt completed by a generic ChatGPT agent.
- **Blinding:** Candidate names are replaced by neutral labels before rubric scoring. The label key is disclosed only with the final results.
- **Budget:** One JEFF analysis call, one JEFF generation call, one generic Gemini call, and one ChatGPT agent turn.

This is a product pilot, not a universal model leaderboard. It uses one course, one instructor, one held-out exam, and one evaluator. Scores measure resemblance to the held-out instructor exam—not student learning gains.

## Files

- `source-packet.md`: common input supplied to every candidate
- `generic-prompt.md`: one-shot prompt supplied to generic baselines
- `rubric.json`: scoring rubric frozen before generation
- `raw/`: unedited candidate responses
- `results.json`: blinded rubric scores and disclosed candidate mapping
