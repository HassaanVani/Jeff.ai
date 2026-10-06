"use client";

import { useEffect, useMemo, useState } from "react";
import MathRenderer from "@/app/components/MathRenderer";
import { readApiJson } from "@/lib/api-response";
import type { BenchmarkRubric, HumanCandidateGrade } from "@/lib/benchmark-human-grading";
import styles from "./grade.module.css";

interface ExamQuestion {
  number: number;
  points: number;
  type: string;
  question: string;
  options?: string[] | null;
  correctAnswer?: string;
  solution: string;
}

interface Candidate {
  label: string;
  exam: {
    title: string;
    instructions: string;
    totalPoints: number;
    timeLimit: string;
    questions: ExamQuestion[];
  };
}

interface WorkspaceData {
  batch: {
    benchmarkVersion: number;
    batchId: string;
    datasetId: string;
    track: string;
    rubricVersion: string;
  };
  rubric: BenchmarkRubric;
  instructions: string;
  candidates: Candidate[];
  references: Array<{ id: string; label: string }>;
  alreadySubmitted: boolean;
  outputFilename: string;
}

interface Draft {
  grades: HumanCandidateGrade[];
  affirmBlind: boolean;
}

function blankGrades(data: WorkspaceData): HumanCandidateGrade[] {
  return data.candidates.map((candidate) => ({
    label: candidate.label,
    criteria: Object.fromEntries(data.rubric.criteria.map((criterion) => [criterion.id, null])),
    rationales: Object.fromEntries(data.rubric.criteria.map((criterion) => [criterion.id, ""])),
  }));
}

function gradeTotal(grade: HumanCandidateGrade | undefined, rubric: BenchmarkRubric): number {
  if (!grade) return 0;
  return rubric.criteria.reduce((total, criterion) => {
    const score = grade.criteria[criterion.id];
    return total + (typeof score === "number" ? score : 0);
  }, 0);
}

function gradeComplete(grade: HumanCandidateGrade | undefined, rubric: BenchmarkRubric): boolean {
  if (!grade) return false;
  return rubric.criteria.every((criterion) => {
    const score = grade.criteria[criterion.id];
    return typeof score === "number"
      && score >= 0
      && score <= criterion.maxPoints
      && Boolean(grade.rationales[criterion.id]?.trim());
  });
}

export default function BlindGrader({ batchId }: { batchId: string }) {
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [grades, setGrades] = useState<HumanCandidateGrade[]>([]);
  const [activeCandidate, setActiveCandidate] = useState(0);
  const [activeReference, setActiveReference] = useState("held-out-exam.pdf");
  const [showSolutions, setShowSolutions] = useState(false);
  const [affirmBlind, setAffirmBlind] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [savedFilename, setSavedFilename] = useState("");
  const [draftReady, setDraftReady] = useState(false);

  const draftKey = `jeff:benchmark-human-grade:${batchId}`;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`/api/benchmark-grade?batch=${encodeURIComponent(batchId)}`, { cache: "no-store" });
        const payload = await readApiJson<WorkspaceData & { error?: string }>(response);
        if (!response.ok) throw new Error(payload.error || "Unable to load the grading workspace.");
        if (cancelled) return;
        setData(payload);
        const initial = blankGrades(payload);
        try {
          const stored = window.localStorage.getItem(draftKey);
          if (stored) {
            const draft = JSON.parse(stored) as Draft;
            const labels = new Set(payload.candidates.map((candidate) => candidate.label));
            if (draft.grades?.length === labels.size && draft.grades.every((grade) => labels.has(grade.label))) {
              setGrades(draft.grades);
              setAffirmBlind(Boolean(draft.affirmBlind));
            } else {
              setGrades(initial);
            }
          } else {
            setGrades(initial);
          }
        } catch {
          setGrades(initial);
        }
        setDraftReady(true);
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Unable to load the grading workspace.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [batchId, draftKey]);

  useEffect(() => {
    if (!draftReady || !data || savedFilename) return;
    window.localStorage.setItem(draftKey, JSON.stringify({ grades, affirmBlind } satisfies Draft));
  }, [affirmBlind, data, draftKey, draftReady, grades, savedFilename]);

  const candidate = data?.candidates[activeCandidate];
  const activeGrade = candidate ? grades.find((grade) => grade.label === candidate.label) : undefined;
  const allComplete = useMemo(
    () => Boolean(data) && data!.candidates.every((entry) => gradeComplete(grades.find((grade) => grade.label === entry.label), data!.rubric)),
    [data, grades],
  );

  function updateCriterion(criterionId: string, value: number | null) {
    if (!candidate) return;
    setGrades((current) => current.map((grade) => grade.label === candidate.label
      ? { ...grade, criteria: { ...grade.criteria, [criterionId]: value } }
      : grade));
  }

  function updateRationale(criterionId: string, value: string) {
    if (!candidate) return;
    setGrades((current) => current.map((grade) => grade.label === candidate.label
      ? { ...grade, rationales: { ...grade.rationales, [criterionId]: value } }
      : grade));
  }

  async function submitGrade() {
    if (!data || !allComplete || !affirmBlind || data.alreadySubmitted) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/benchmark-grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId, affirmBlind, grades }),
      });
      const result = await readApiJson<{ saved?: boolean; filename?: string; error?: string; issues?: string[] }>(response);
      if (!response.ok || !result.saved || !result.filename) {
        throw new Error(result.issues?.join(" ") || result.error || "The grade could not be saved.");
      }
      window.localStorage.removeItem(draftKey);
      setSavedFilename(result.filename);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "The grade could not be saved.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <main className={styles.statePage}><p>Opening the sealed workspace...</p></main>;
  if (error && !data) return <main className={styles.statePage}><h1>Workspace unavailable</h1><p>{error}</p></main>;
  if (!data || !candidate || !activeGrade) return null;

  const referenceUrl = `/api/benchmark-grade/file?batch=${encodeURIComponent(batchId)}&reference=${encodeURIComponent(activeReference)}`;
  const instructionRules = data.instructions.split("\n").filter((line) => line.startsWith("- ")).map((line) => line.slice(2));
  const sourceReferences = data.references.filter((reference) => reference.id.startsWith("sources/"));
  const activeReferenceLabel = data.references.find((reference) => reference.id === activeReference)?.label || "Reference";

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <div>
          <p className={styles.eyebrow}>Benchmark 003 / human pilot</p>
          <h1>Blind grading workspace</h1>
        </div>
        <div className={styles.seal}><span aria-hidden="true" /> Identity sealed</div>
      </header>

      <section className={styles.contextBar} aria-label="Pilot details">
        <div><span>Dataset</span><strong>{data.batch.datasetId.replaceAll("-", " ")}</strong></div>
        <div><span>Track</span><strong>{data.batch.track.replaceAll("-", " ")}</strong></div>
        <div><span>Rubric</span><strong>v{data.batch.rubricVersion} / {data.rubric.maximumScore} points</strong></div>
        <details>
          <summary>Grading rules</summary>
          <ul>{instructionRules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        </details>
      </section>

      {data.alreadySubmitted && !savedFilename ? (
        <div className={styles.notice}>A human grade is already saved for this pilot. The workspace is read-only.</div>
      ) : null}
      {error ? <div className={styles.error} role="alert">{error}</div> : null}

      <div className={styles.workspace}>
        <section className={styles.candidatePane} aria-labelledby="candidate-heading">
          <div className={styles.paneHeader}>
            <div>
              <p className={styles.eyebrow}>Anonymous candidate</p>
              <h2 id="candidate-heading">{candidate.label}</h2>
            </div>
            <div className={styles.candidateTabs} role="tablist" aria-label="Candidates">
              {data.candidates.map((entry, index) => {
                const complete = gradeComplete(grades.find((grade) => grade.label === entry.label), data.rubric);
                return (
                  <button
                    key={entry.label}
                    type="button"
                    role="tab"
                    aria-selected={activeCandidate === index}
                    className={activeCandidate === index ? styles.activeTab : ""}
                    onClick={() => { setActiveCandidate(index); setShowSolutions(false); }}
                  >
                    {entry.label}<span className={complete ? styles.completeDot : styles.incompleteDot} aria-label={complete ? "complete" : "incomplete"} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.examMeta}>
            <div><span>Title</span><strong>{candidate.exam.title}</strong></div>
            <div><span>Time</span><strong>{candidate.exam.timeLimit}</strong></div>
            <div><span>Points</span><strong>{candidate.exam.totalPoints}</strong></div>
          </div>
          <p className={styles.examInstructions}>{candidate.exam.instructions}</p>

          <div className={styles.questionList}>
            {candidate.exam.questions.map((question) => (
              <article className={styles.question} key={question.number}>
                <header>
                  <span>Question {question.number}</span>
                  <span>{question.points} points</span>
                </header>
                <MathRenderer text={question.question} className={styles.questionText} tagName="div" />
                {question.options?.length ? (
                  <ol className={styles.options} type="A">
                    {question.options.map((option) => <li key={option}><MathRenderer text={option} tagName="span" /></li>)}
                  </ol>
                ) : null}
                {showSolutions ? (
                  <div className={styles.solution}>
                    <p className={styles.eyebrow}>Candidate solution</p>
                    <MathRenderer text={question.solution} className={styles.solutionText} tagName="div" />
                  </div>
                ) : null}
              </article>
            ))}
          </div>
          <button className={styles.solutionToggle} type="button" onClick={() => setShowSolutions((visible) => !visible)}>
            {showSolutions ? "Hide candidate solutions" : "Show candidate solutions"}
          </button>
        </section>

        <section className={styles.referencePane} aria-labelledby="reference-heading">
          <div className={styles.paneHeader}>
            <div>
              <p className={styles.eyebrow}>Comparison evidence</p>
              <h2 id="reference-heading">{activeReferenceLabel}</h2>
            </div>
            <div className={styles.referenceControls}>
              <button type="button" className={activeReference === "held-out-exam.pdf" ? styles.activeTab : ""} onClick={() => setActiveReference("held-out-exam.pdf")}>Exam</button>
              <button type="button" className={activeReference === "held-out-solutions.pdf" ? styles.activeTab : ""} onClick={() => setActiveReference("held-out-solutions.pdf")}>Solutions</button>
              <select
                aria-label="Generator-visible source"
                value={activeReference.startsWith("sources/") ? activeReference : ""}
                onChange={(event) => event.target.value && setActiveReference(event.target.value)}
              >
                <option value="">Sources</option>
                {sourceReferences.map((reference) => <option value={reference.id} key={reference.id}>{reference.label}</option>)}
              </select>
            </div>
          </div>
          <iframe className={styles.pdfFrame} src={referenceUrl} title={activeReferenceLabel} />
        </section>

        <aside className={styles.scorePane} aria-labelledby="score-heading">
          <div className={styles.scoreHeader}>
            <div>
              <p className={styles.eyebrow}>Score {candidate.label}</p>
              <h2 id="score-heading">Rubric</h2>
            </div>
            <strong>{gradeTotal(activeGrade, data.rubric)}<span>/{data.rubric.maximumScore}</span></strong>
          </div>

          <div className={styles.criteriaList}>
            {data.rubric.criteria.map((criterion) => (
              <fieldset className={styles.criterion} key={criterion.id}>
                <div className={styles.criterionHeader}>
                  <label htmlFor={`${candidate.label}-${criterion.id}`}>{criterion.label}</label>
                  <div>
                    <input
                      id={`${candidate.label}-${criterion.id}`}
                      type="number"
                      min="0"
                      max={criterion.maxPoints}
                      step="1"
                      value={activeGrade.criteria[criterion.id] ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateCriterion(criterion.id, value === "" ? null : Number(value));
                      }}
                      disabled={data.alreadySubmitted}
                    />
                    <span>/{criterion.maxPoints}</span>
                  </div>
                </div>
                <p>{criterion.evidence}</p>
                <textarea
                  aria-label={`${criterion.label} rationale for ${candidate.label}`}
                  placeholder="Evidence-specific rationale"
                  rows={3}
                  value={activeGrade.rationales[criterion.id] || ""}
                  onChange={(event) => updateRationale(criterion.id, event.target.value)}
                  disabled={data.alreadySubmitted}
                />
              </fieldset>
            ))}
          </div>

          <div className={styles.submitArea}>
            <label className={styles.affirmation}>
              <input type="checkbox" checked={affirmBlind} onChange={(event) => setAffirmBlind(event.target.checked)} disabled={data.alreadySubmitted} />
              <span>I graded independently and did not access candidate identities or another grader&apos;s scores.</span>
            </label>
            <p className={styles.draftStatus}>Draft saves in this browser. Final submission writes one grade file.</p>
            <button
              className={styles.submitButton}
              type="button"
              disabled={!allComplete || !affirmBlind || submitting || data.alreadySubmitted || Boolean(savedFilename)}
              onClick={submitGrade}
            >
              {submitting ? "Saving..." : "Submit blind grade"}
            </button>
          </div>
        </aside>
      </div>

      {savedFilename ? (
        <div className={styles.savedModal} role="dialog" aria-modal="true" aria-labelledby="saved-title">
          <div>
            <p className={styles.eyebrow}>Grade saved</p>
            <h2 id="saved-title">Your part is complete.</h2>
            <p><code>{savedFilename}</code> is now in the sealed pilot batch.</p>
            <p>Return to Codex and tell me you submitted it. I can validate it, count it into the aggregate, and finish the pilot.</p>
          </div>
        </div>
      ) : null}
    </main>
  );
}
