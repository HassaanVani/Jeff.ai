"use client";

import { useRef, useEffect, useState } from "react";
import styles from "../page.module.css";
import { GeneratedExam } from "@/lib/gemini/client";
import { UserAnswer } from "../types";
import MathRenderer from "./MathRenderer";
import { collection, addDoc } from "firebase/firestore";
import { db, isFirebaseConfigured } from "@/lib/firebase";

interface ExamTakerProps {
  exam: GeneratedExam;
  userAnswers: UserAnswer[];
  showResults: boolean;
  timeLeft: number | null;
  onUpdateAnswer: (questionNum: number, answer: string) => void;
  onSubmit: () => void;
  onSelfGrade: (questionNum: number, grade: "correct" | "partial" | "incorrect") => void;
  onBack: () => void;
  examId?: string | null;
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function ExamTaker({
  exam, userAnswers, showResults, timeLeft,
  onUpdateAnswer, onSubmit, onSelfGrade, onBack, examId,
}: ExamTakerProps) {
  const questionRefs = useRef<Map<number, HTMLElement>>(new Map());

  const [questionOverlaps, setQuestionOverlaps] = useState<Record<number, boolean>>({});
  const [overallScore, setOverallScore] = useState<number>(5);
  const [comments, setComments] = useState<Record<number, string>>({});
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleToggleOverlap = (qNum: number) => {
    setQuestionOverlaps((prev) => ({ ...prev, [qNum]: !prev[qNum] }));
  };

  const handleCommentChange = (qNum: number, val: string) => {
    setComments((prev) => ({ ...prev, [qNum]: val }));
  };

  const handleFeedbackSubmit = async () => {
    setSubmitting(true);
    try {
      const payload = {
        examId: examId || null,
        title: exam.title,
        timestamp: new Date().toISOString(),
        overallScore,
        questionOverlaps: exam.questions.map((q) => ({
          questionNumber: q.number,
          overlapped: !!questionOverlaps[q.number],
          comment: comments[q.number] || "",
        })),
      };

      if (isFirebaseConfigured && db) {
        await addDoc(collection(db, "feedback"), payload);
      } else {
        console.log("Firebase not configured. Accuracy feedback payload:", payload);
      }
      setFeedbackSubmitted(true);
    } catch (err) {
      console.error("Failed to submit feedback:", err);
      alert("Could not submit feedback: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSubmitting(false);
    }
  };

  const correctCount = userAnswers.filter((a) => a.isCorrect === true && !a.isPartial).length;
  const partialCount = userAnswers.filter((a) => a.isPartial === true).length;
  const gradedTotal = userAnswers.filter((a) => a.isCorrect !== undefined).length;

  // Auto-submit when time runs out
  const autoSubmitRef = useRef(false);
  useEffect(() => {
    if (timeLeft !== null && timeLeft <= 0 && !showResults && !autoSubmitRef.current) {
      autoSubmitRef.current = true;
      onSubmit();
    }
  }, [timeLeft, showResults, onSubmit]);

  // Reset auto-submit flag when starting a new exam
  useEffect(() => {
    autoSubmitRef.current = false;
  }, [exam]);

  return (
    <section className={styles.takingSection}>
      <div className={styles.examBar}>
        <div>
          <h2>{exam.title}</h2>
          {showResults && (
            <span className={styles.scoreDisplay}>
              Score: {correctCount}{partialCount > 0 ? ` + ${partialCount} partial` : ""}/{gradedTotal}
            </span>
          )}
        </div>
        <div className={styles.examActions}>
          {!showResults && timeLeft !== null && (
            <span className={`${styles.timer} ${timeLeft <= 60 ? styles.timerDanger : timeLeft <= 300 ? styles.timerWarning : ""}`}>
              {formatTime(timeLeft)}
            </span>
          )}
          {!showResults ? (
            <button onClick={onSubmit} className={styles.primaryBtn}>Submit</button>
          ) : (
            <button onClick={onBack} className={styles.secondaryBtn}>Back to Review</button>
          )}
        </div>
      </div>

      <nav className={styles.questionNav}>
        {exam.questions.map((q) => {
          const ua = userAnswers.find((a) => a.questionNum === q.number);
          const navClass = showResults && ua?.isCorrect !== undefined
            ? ua.isPartial ? styles.navPartial : ua.isCorrect ? styles.navCorrect : styles.navIncorrect
            : ua?.answer ? styles.navAnswered : "";
          return (
            <button
              key={q.number}
              className={`${styles.navBtn} ${navClass}`}
              onClick={() => questionRefs.current.get(q.number)?.scrollIntoView({ behavior: "smooth", block: "center" })}
            >
              {q.number}
            </button>
          );
        })}
      </nav>

      {showResults && (
        <div style={{
          background: "rgba(249, 115, 22, 0.05)",
          border: "1px solid var(--border-subtle)",
          borderRadius: "var(--radius-md)",
          padding: "var(--space-5)",
          marginBottom: "var(--space-6)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--space-4)"
        }}>
          <h3 style={{ color: "var(--accent)", margin: 0, fontSize: "1.1rem" }}>🎯 Did JEFF Predict Your Actual Exam?</h3>
          {feedbackSubmitted ? (
            <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", margin: 0 }}>
              Thank you! Your feedback has been uploaded to the forecasting engine to improve accuracy.
            </p>
          ) : (
            <>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", margin: 0 }}>
                Help tune JEFF's predictive neural prompt engine. Check the questions below that matched concepts or formats on your real exam:
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", margin: "var(--space-2) 0" }}>
                {exam.questions.map((q) => {
                  const isChecked = !!questionOverlaps[q.number];
                  return (
                    <div key={q.number} style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", padding: "var(--space-3)", background: "rgba(255, 255, 255, 0.02)", borderRadius: "var(--radius-sm)", border: "1px solid rgba(255, 255, 255, 0.05)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                        <input
                          type="checkbox"
                          id={`overlap-${q.number}`}
                          checked={isChecked}
                          onChange={() => handleToggleOverlap(q.number)}
                          style={{ cursor: "pointer", accentColor: "var(--accent)" }}
                        />
                        <label htmlFor={`overlap-${q.number}`} style={{ fontSize: "0.875rem", cursor: "pointer", color: "var(--text-primary)" }}>
                          <strong>Question {q.number}:</strong> {q.question.substring(0, 70)}...
                        </label>
                      </div>
                      {isChecked && (
                        <input
                          type="text"
                          placeholder="Optional: How similar was it? (e.g. same values, same concept, different numbers)"
                          value={comments[q.number] || ""}
                          onChange={(e) => handleCommentChange(q.number, e.target.value)}
                          style={{
                            width: "100%",
                            padding: "var(--space-2)",
                            fontSize: "0.75rem",
                            background: "rgba(0,0,0,0.2)",
                            border: "1px solid var(--border-subtle)",
                            borderRadius: "var(--radius-sm)",
                            color: "var(--text-primary)",
                            marginTop: "var(--space-1)"
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "var(--space-3)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                  <span style={{ fontSize: "0.875rem", color: "var(--text-secondary)" }}>Forecasting Utility:</span>
                  <select
                    value={overallScore}
                    onChange={(e) => setOverallScore(Number(e.target.value))}
                    style={{
                      background: "rgba(0,0,0,0.3)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: "var(--radius-sm)",
                      color: "var(--text-primary)",
                      padding: "var(--space-1) var(--space-2)",
                      fontSize: "0.8125rem"
                    }}
                  >
                    <option value={5}>5 ★ - Excellent Match</option>
                    <option value={4}>4 ★ - Good Match</option>
                    <option value={3}>3 ★ - Moderate Match</option>
                    <option value={2}>2 ★ - Low Match</option>
                    <option value={1}>1 ★ - No Match</option>
                  </select>
                </div>
                <button
                  onClick={handleFeedbackSubmit}
                  disabled={submitting}
                  className={styles.primaryBtn}
                  style={{ padding: "var(--space-2) var(--space-4)" }}
                >
                  {submitting ? "Uploading..." : "Submit Accuracy Report"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      <div className={styles.questions}>
        {exam.questions.map((q) => {
          const ua = userAnswers.find((a) => a.questionNum === q.number);
          const isMCQ = q.type === "multiple-choice" && q.options;
          const feedbackClass = showResults && ua?.isCorrect !== undefined
            ? ua.isPartial ? styles.partial : ua.isCorrect ? styles.correct : styles.incorrect
            : "";

          return (
            <article
              key={q.number}
              ref={(el) => { if (el) questionRefs.current.set(q.number, el); }}
              className={`${styles.question} ${feedbackClass}`}
            >
              <header className={styles.qHead}>
                <span className={styles.qNum}>Q{q.number}</span>
                <span className={styles.qPts}>{q.points} pts</span>
              </header>

              <MathRenderer text={q.question} className={styles.qText} tagName="p" />

              {q.options ? (
                <div className={styles.mcqOptions}>
                  {q.options.map((opt, i) => {
                    const letter = String.fromCharCode(65 + i);
                    const isSelected = ua?.answer === letter;
                    return (
                      <label
                        key={i}
                        className={`${styles.mcqOption} ${isSelected ? styles.selected : ""}`}
                      >
                        <input
                          type="radio"
                          name={`q${q.number}`}
                          value={letter}
                          checked={isSelected}
                          onChange={() => onUpdateAnswer(q.number, letter)}
                          disabled={showResults}
                        />
                        <MathRenderer text={opt} tagName="span" />
                      </label>
                    );
                  })}
                </div>
              ) : (
                <textarea
                  className={styles.answerInput}
                  placeholder="Your answer..."
                  value={ua?.answer || ""}
                  onChange={(e) => onUpdateAnswer(q.number, e.target.value)}
                  disabled={showResults}
                  rows={4}
                />
              )}

              {showResults && (
                <div className={styles.feedbackBox}>
                  <strong>Solution:</strong>
                  <MathRenderer text={q.solution} tagName="p" />
                  {!isMCQ && (
                    <div className={styles.selfGradeRow}>
                      <span className={styles.selfGradeLabel}>How did you do?</span>
                      <div className={styles.selfGradeBtns}>
                        <button
                          className={`${styles.selfGradeBtn} ${styles.selfGradeCorrect} ${ua?.isCorrect && !ua?.isPartial ? styles.selfGradeActive : ""}`}
                          onClick={() => onSelfGrade(q.number, "correct")}
                        >
                          Correct
                        </button>
                        <button
                          className={`${styles.selfGradeBtn} ${styles.selfGradePartial} ${ua?.isPartial ? styles.selfGradeActive : ""}`}
                          onClick={() => onSelfGrade(q.number, "partial")}
                        >
                          Partial
                        </button>
                        <button
                          className={`${styles.selfGradeBtn} ${styles.selfGradeIncorrect} ${ua?.isCorrect === false && !ua?.isPartial ? styles.selfGradeActive : ""}`}
                          onClick={() => onSelfGrade(q.number, "incorrect")}
                        >
                          Incorrect
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
