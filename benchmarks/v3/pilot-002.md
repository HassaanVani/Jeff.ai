# Benchmark 003 replication pilot 002

Date: 2026-08-12

Dataset: `chemical-science-exam-4`

Track: `product-default`

Frozen JEFF commit: `766246c6a95fff7b2660c6c71a112b1cfdcc3d60`

Input SHA-256: `5f14f8de2c970261d141910941b7b67cd3e8ad5cd1243bd13fcf3008a01cdedd`

## Purpose

This replication tested whether JEFF's structural-fidelity advantage from the Linear Algebra pilot repeated in a different discipline without requiring another human grader. No JEFF generation code changed between candidates or repeats.

## Generation

Six successful exams entered the blinded packet: three JEFF repeats and three generic Gemini repeats. Both candidates received the same nine generator-visible PDFs and the same short task. The complete OCW Exam 4 and solutions remained grader-only.

Nine JEFF or Gemini attempts were recorded in total. Three JEFF attempts failed before candidate generation during benchmark startup: two local-server connection failures and one production-authentication mismatch. They remain in failure accounting and were excluded from the candidate packet as infrastructure failures. After the intended local development path was restored, all three planned JEFF repeats succeeded. All three generic Gemini repeats succeeded.

## Blind grading

Batch: `chemical-science-exam-4-product-default-pilot-002`

Anonymous candidates: 6

Graders: 4

Grader families: 2

- Two isolated GPT-family passes
- Two isolated Gemini-family passes
- One forward and one reverse candidate order per family
- No grader received the identity key or another grader's work

Every grade passed the frozen schema validator before identity reveal. Scores were averaged within each grader family first, then the two family means received equal weight.

## Final result

| Candidate | Runs | Mean | Standard deviation | 95% confidence interval |
| --- | ---: | ---: | ---: | ---: |
| JEFF | 3 | **85.17** | 2.40 | 82.45 to 87.89 |
| Generic Gemini | 3 | **80.67** | 2.53 | 77.80 to 83.53 |

JEFF led by 4.50 points.

| Repeat | JEFF | Generic Gemini | Difference |
| --- | ---: | ---: | ---: |
| 1 | 84.75 | 82.00 | +2.75 |
| 2 | 83.00 | 77.75 | +5.25 |
| 3 | 87.75 | 82.25 | +5.50 |

| Criterion | JEFF mean | Generic Gemini mean | Difference |
| --- | ---: | ---: | ---: |
| Held-out topic fidelity | 15.50 | 14.42 | +1.08 |
| Held-out format fidelity | 11.08 | 9.42 | +1.66 |
| Difficulty alignment | 12.75 | 12.42 | +0.33 |
| Instructor style alignment | 7.75 | 7.67 | +0.08 |
| Solution correctness | 19.42 | 18.50 | +0.92 |
| Originality | 9.58 | 9.75 | -0.17 |
| Source grounding | 9.08 | 8.50 | +0.58 |

The strongest repeat-level agreement occurred on JEFF repeat 3: Gemini-family graders gave it 89.0 and GPT-family graders gave it 86.5. JEFF's largest average advantage again appeared in format fidelity, followed by topic fidelity and correctness. Generic Gemini held a negligible originality advantage.

## Shared limitations found by graders

- Both systems omitted nuclear kinetics, which appeared on the held-out exam.
- Both systems often used fewer, larger questions than the held-out seven-question structure.
- Several exams overweighted electrochemistry or kinetics relative to the held-out distribution.
- Gemini-family graders were consistently more generous than GPT-family graders, especially on generic Gemini outputs. Equal family weighting prevented this from changing either family's influence.

## Verdict

The result strengthens the development hypothesis that JEFF predicts assessment structure more reliably than a direct Gemini request. The advantage repeated in a second discipline, across three runs per candidate, without human grading, and format fidelity was again the clearest separator.

This is still not publishable benchmark evidence. The dataset is internal-only under the OCW license, the equal-budget track is unfinished, the held-out exam is public and may exist in model training data, only two grader families were used, and three infrastructure failures affected JEFF's attempt count. The cross-dataset publication gates remain closed.
