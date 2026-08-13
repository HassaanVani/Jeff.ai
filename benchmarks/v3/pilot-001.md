# Benchmark 003 pilot 001

Date: 2026-08-11

Dataset: `linear-algebra-exam-3`

Track: `product-default`

Input SHA-256: `3814e6eedae29d467635796acd7ba919e6983beb7b992c018ba1a1caaf48c753`

## Recorded attempts

| Candidate | Repeat | Outcome | Elapsed |
| --- | ---: | --- | ---: |
| JEFF | 1 | Failed closed after the solution verifier omitted question 3; the configured backup model had no available quota | 185.2 seconds |
| Generic Gemini | 1 | Successful | 44.5 seconds |
| JEFF | 2 | Successful after the verifier batching fix | 72.8 seconds |

The failed JEFF attempt remains recorded and was excluded from the anonymous candidate packet, not deleted.

## Fixes prompted by the pilot

- Verify at most four non-multiple-choice questions per call.
- Retry only omitted question numbers once.
- Do not resend source PDFs during solution verification or targeted repair.
- Do not retry a backup model when its daily quota is explicitly zero.
- Preserve usage metadata for every compiler model call instead of only the last call.
- Allow failed attempts to remain in failure accounting without claiming completed model attestation.

## Successful JEFF compiler trace

- Four top-level questions
- 100 total points
- 50-minute time limit
- Zero structural validation issues
- Zero originality warnings
- Zero repair attempts
- Four independently verified solutions
- One analysis call, one generation call, and one batched verification call

## Usage note

The generic run recorded 35,980 prompt tokens and 4,236 output tokens. The successful JEFF run recorded its analysis call and final verification call, but the pre-fix API omitted the initial generation call from returned usage metadata. Complete per-call usage capture was implemented immediately afterward. This run must not be used for a token-efficiency comparison.

## Blinded packet

Batch: `linear-algebra-exam-3-product-default-2026-08-11-3fa94d67`

Mode: development only

Candidates: 2

Recorded attempts: 3

Excluded failures: 1

Identity key opened: true, after three valid blind grades were submitted

No candidate score or winner is reported until an independent grader submits the frozen rubric without access to the identity key.

## Independent blind grade

Grader: `independent-gpt-pilot-001`

Grader family: `openai-gpt`

Schema validation: passed

| Anonymous candidate | Score |
| --- | ---: |
| Alder | 67 / 100 |
| Birch | 64 / 100 |

The grader affirmed independent scoring and no access to the identity key. Candidate identities remain sealed. One grader is sufficient for this development pilot, but not for a formal aggregate or winner claim.

## Second independent blind grade

Grader: `independent-gemini-pilot-001`

Grader family: `google-gemini`

Model: `gemini-3.6-flash`

Schema validation: passed

| Anonymous candidate | Gemini score | Two-grader mean |
| --- | ---: | ---: |
| Alder | 83 / 100 | 75.0 / 100 |
| Birch | 89 / 100 | 76.5 / 100 |

Gemini used 52,062 prompt tokens and 709 output tokens. The candidate ordering reversed relative to the first grader. The largest scoring disagreements were difficulty alignment and originality, especially for Birch.

## Human blind grade

Grader: `human-pilot-001`

Grader family: `human`

Schema validation: passed

| Anonymous candidate | Human score |
| --- | ---: |
| Alder | 75 / 100 |
| Birch | 86 / 100 |

The human grader submitted before seeing candidate identities or either independent model grader's scores. The grader was not proficient enough in linear algebra to independently verify solution correctness, so both candidates received full correctness points from the human grade. This limitation did not determine the winner: replacing those two human correctness scores with the mean correctness score from the model graders increases JEFF's lead.

## Final aggregate and identity reveal

Aggregated: 2026-08-12

Graders: 3

Grader families: `human`, `openai-gpt`, `google-gemini`

| Revealed candidate | Anonymous label | Human | GPT | Gemini | Final mean |
| --- | --- | ---: | ---: | ---: | ---: |
| JEFF | Birch | 86 | 64 | 89 | **79.67** |
| Generic Gemini | Alder | 75 | 67 | 83 | **75.00** |

JEFF led this development pilot by 4.67 points.

| Criterion | JEFF | Generic Gemini | Difference |
| --- | ---: | ---: | ---: |
| Held-out topic fidelity | 14.33 | 12.67 | +1.66 |
| Held-out format fidelity | 11.33 | 8.33 | +3.00 |
| Difficulty alignment | 10.33 | 11.00 | -0.67 |
| Instructor style alignment | 7.33 | 7.00 | +0.33 |
| Solution correctness | 19.67 | 18.00 | +1.67 |
| Originality | 7.00 | 8.33 | -1.33 |
| Source grounding | 9.67 | 9.67 | 0.00 |

The strongest JEFF advantage was format fidelity. Its clearest weakness was originality: the GPT grader found several questions to be close transformations of generator-visible examples, while the human and Gemini graders did not. Grader disagreement was substantial, including a 25-point spread on JEFF's total score, so criterion-level conclusions remain provisional.

## Pilot verdict

Benchmark 003 pilot 001 is complete. It is a positive development signal for JEFF, not a publishable ranking. The batch has only one successful run per candidate, covers one dataset, lacks the equal-budget track, contains one excluded JEFF failure, and uses a public held-out exam that may be present in model training data. The cross-dataset publication gates remain closed.
