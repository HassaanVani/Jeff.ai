# Benchmark 001 reassessment

Date: 2026-08-09

## Verdict

Benchmark 001 should be retained as an archived pilot, but its 95 / 91 / 87 ordering should not be treated as evidence that one system is better than another. The four-point gaps are smaller than the uncertainty introduced by the test design, generation setup, and single grader.

The evidence does not prove that JEFF won. It also does not support the conclusion that generic ChatGPT beat JEFF. A new run is required.

## Material problems

### 1. The task did not match the held-out exam

The held-out exam contained 23 questions: 15 multiple-choice and 8 free-response. Every candidate was required to generate exactly 8 free-response questions. The benchmark therefore omitted most of the target exam's question-format distribution while awarding points for format and instructor fit.

### 2. The generic baseline prompt was heavily engineered

The generic prompt explicitly requested the packet's topic balance, difficulty, question length, multi-part structure, numerical style, instructional voice, exact point total, time limit, rationales, labels, and JSON schema. This is a strong custom exam-generation prompt, not a normal generic assistant request.

That makes the comparison closer to JEFF versus a manually reconstructed version of JEFF's workflow than JEFF versus a generic assistant.

### 3. The ChatGPT baseline is not reproducible

The ChatGPT artifact does not record a model identifier, inference settings, token usage, or a machine-executable generation path. It was produced through an agent turn and cannot be reproduced as a stable consumer ChatGPT baseline.

### 4. One run and one grader cannot resolve four points

Each candidate generated one exam. One GPT-family Codex grader assigned every subjective score. Candidate identities were hidden, which was good, but identity blinding does not remove model-family taste or ordinary sampling variance.

No grader prompt, independent score set, disagreement measure, or adjudication record was saved.

### 5. Large rubric sections did not discriminate

Every candidate received 23 / 25 for topic alignment and 10 / 10 for coverage balance. One-third of the entire rubric therefore produced no separation. The final ranking depended on small subjective differences in voice, depth, and solution quality.

### 6. JEFF received a correctness deduction for a non-correctness issue

JEFF received 9 / 10 for answer quality because its nuclear question used the scientifically standard proton mass instead of the packet's mislabeled hydrogen-atom mass value. The grading notes explicitly call JEFF's answer scientifically sound.

Source-only compliance was not a separate rubric category. Deducting an answer-correctness point for this behavior mixed two different criteria.

### 7. Source imitation was not measured

A mechanical five-word phrase-overlap diagnostic on question text gives:

| Candidate | Source five-word overlap |
| --- | ---: |
| Generic ChatGPT agent | 8.4% |
| JEFF | 3.2% |
| Generic Gemini | 3.0% |

This is not a quality score, but it shows that the winning candidate stayed much closer to the source wording and structure. The rubric rewarded instructor voice without separately measuring originality, so source-template imitation could look like superior prediction.

### 8. Input and inference conditions differed

JEFF received a generated PDF through its fast text-extraction route and used two Gemini calls. Generic Gemini received pristine Markdown in one direct API call with explicit temperature and output-token settings. The ChatGPT agent's inference budget is unknown.

These are legitimate product configurations, but they do not support a strict controlled-model claim without an additional equal-budget track.

## Benchmark 002 protocol

### Freeze before generation

- Publish and hash the datasets, task prompt, rubric, grader prompt, model identifiers, inference settings, and random seeds.
- Keep held-out exams inaccessible to generators and generation operators.
- Preserve complete machine-readable run metadata, including failures.

### Use multiple course datasets

- At least 5 courses across at least 3 disciplines.
- At least 2 instructors when possible.
- Each dataset needs source materials, one or more prior exams, and a genuinely held-out target exam.
- Score the complete target format, including multiple-choice, free-response, and mixed formats.

### Run two fairness tracks

1. Product-default track: each product receives the same files and the same short user request, then runs with its normal product workflow.
2. Equal-budget track: each candidate receives the same input representation, maximum tokens, number of model calls, and generation constraints.

Generic baselines should receive a short natural request. Formatting into a shared grading schema should happen after generation through a neutral adapter, not through a candidate-specific engineered prompt.

### Repeat generation

- At least 3 runs per candidate per course.
- Randomize candidate labels independently for every grading batch.
- Report means, ranges, standard deviations, and confidence intervals rather than a single total.

### Separate the score dimensions

- Held-out topic coverage
- Held-out format distribution
- Difficulty alignment
- Instructor-style alignment using question stems only
- Solution correctness using solutions only
- Source originality and phrase overlap
- Unsupported content or source-compliance violations
- Cost, latency, token use, and failure rate

### Use independent grading

- At least 3 blinded graders from different model families.
- Add a human instructor or subject-matter expert for correctness and style on a representative subset.
- Record every score and rationale before opening the identity key.
- Report inter-rater agreement and adjudicate large disagreements without candidate identities.

## Highest-value next task

Build Benchmark 002 as a repeatable evaluation harness before adding another major product feature. JEFF already has a credible product workflow. What it lacks is reliable evidence that the workflow improves exam fidelity across courses.
