"use client";

import { useRef, useEffect, useState } from "react";
import styles from "../page.module.css";
import { GeneratedExam } from "@/lib/gemini/client";
import { UserAnswer } from "../types";
import MathRenderer from "./MathRenderer";
import { collection, addDoc } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";

interface ExamTakerProps {
  exam: GeneratedExam;
  userAnswers: UserAnswer[];
  showResults: boolean;
  timeLeft: number | null;
  onUpdateAnswer: (questionNum: number, answer: string) => void;
  onSubmit: () => void;
  onSelfGrade: (questionNum: number, grade: "correct" | "partial" | "incorrect") => void;
  onPracticeWeakAreas?: () => void;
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
  onUpdateAnswer, onSubmit, onSelfGrade, onPracticeWeakAreas, onBack, examId,
}: ExamTakerProps) {
  const questionRefs = useRef<Map<number, HTMLElement>>(new Map());

  const [questionOverlaps, setQuestionOverlaps] = useState<Record<number, boolean>>({});
  const [overallScore, setOverallScore] = useState<number>(5);
  const [comments, setComments] = useState<Record<number, string>>({});
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmIncomplete, setConfirmIncomplete] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const handleToggleOverlap = (qNum: number) => {
    setQuestionOverlaps((prev) => ({ ...prev, [qNum]: !prev[qNum] }));
  };

  const handleCommentChange = (qNum: number, val: string) => {
    setComments((prev) => ({ ...prev, [qNum]: val }));
  };

  const handleFeedbackSubmit = async () => {
    setSubmitting(true);
    setFeedbackError(null);
    try {
      const payload = {
        userId: auth?.currentUser?.uid || null,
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

      if (isFirebaseConfigured && db && auth?.currentUser) {
        await addDoc(collection(db, "feedback"), payload);
      } else {
        console.log("Firebase not configured. Accuracy feedback payload:", payload);
      }
      setFeedbackSubmitted(true);
    } catch (err) {
      console.error("Failed to submit feedback:", err);
      setFeedbackError("Your report could not be sent. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const correctCount = userAnswers.filter((a) => a.isCorrect === true && !a.isPartial).length;
  const partialCount = userAnswers.filter((a) => a.isPartial === true).length;
  const gradedTotal = userAnswers.filter((a) => a.isCorrect !== undefined).length;
  const unansweredCount = userAnswers.filter((a) => !a.answer.trim()).length;
  const pendingGradeCount = exam.questions.filter((question) => question.type !== "multiple-choice" &&
    userAnswers.find((answer) => answer.questionNum === question.number)?.isCorrect === undefined).length;
  const handleSubmitClick = () => {
    if (unansweredCount > 0 && !confirmIncomplete) {
      setConfirmIncomplete(true);
      return;
    }
    onSubmit();
  };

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
              {gradedTotal > 0
                ? `${pendingGradeCount > 0 ? "Score so far" : "Score"}: ${correctCount}${partialCount > 0 ? ` + ${partialCount} partial` : ""}/${gradedTotal}`
                : "Review solutions and grade your answers"}
              {pendingGradeCount > 0 && gradedTotal > 0 ? ` · ${pendingGradeCount} awaiting self-grade` : ""}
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
            <button onClick={handleSubmitClick} className={styles.primaryBtn}>
              {confirmIncomplete ? "Submit anyway" : "Submit exam"}
            </button>
          ) : (
            <>
              {onPracticeWeakAreas && gradedTotal === exam.questions.length && (
                <button onClick={onPracticeWeakAreas} className={styles.primaryBtn}>Practice weak areas</button>
              )}
              <button onClick={onBack} className={styles.secondaryBtn}>Back to Review</button>
            </>
          )}
        </div>
      </div>

      {confirmIncomplete && !showResults && (
        <div className={styles.incompleteNotice} role="status">
          <span>{unansweredCount} {unansweredCount === 1 ? "question is" : "questions are"} unanswered. You can still submit now.</span>
          <button type="button" onClick={() => setConfirmIncomplete(false)}>Keep answering</button>
        </div>
      )}

      <nav className={styles.questionNav} aria-label="Exam questions">
        {exam.questions.map((q) => {
          const ua = userAnswers.find((a) => a.questionNum === q.number);
          const navClass = showResults && ua?.isCorrect !== undefined
            ? ua.isPartial ? styles.navPartial : ua.isCorrect ? styles.navCorrect : styles.navIncorrect
            : ua?.answer ? styles.navAnswered : "";
          return (
            <button
              key={q.number}
              className={`${styles.navBtn} ${navClass}`}
              aria-label={`Go to question ${q.number}${ua?.answer ? ", answered" : ", unanswered"}`}
              onClick={() => questionRefs.current.get(q.number)?.scrollIntoView({ behavior: "smooth", block: "center" })}
            >
              {q.number}
            </button>
          );
        })}
      </nav>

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
                <div className={styles.mcqOptions} role="group" aria-label={`Choices for question ${q.number}`}>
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
                          onChange={() => { setConfirmIncomplete(false); onUpdateAnswer(q.number, letter); }}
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
                  aria-label={`Answer for question ${q.number}`}
                  placeholder="Your answer..."
                  value={ua?.answer || ""}
                  onChange={(e) => { setConfirmIncomplete(false); onUpdateAnswer(q.number, e.target.value); }}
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
                          aria-label={`Mark question ${q.number} correct`}
                          onClick={() => onSelfGrade(q.number, "correct")}
                        >
                          Correct
                        </button>
                        <button
                          className={`${styles.selfGradeBtn} ${styles.selfGradePartial} ${ua?.isPartial ? styles.selfGradeActive : ""}`}
                          aria-label={`Mark question ${q.number} partially correct`}
                          onClick={() => onSelfGrade(q.number, "partial")}
                        >
                          Partial
                        </button>
                        <button
                          className={`${styles.selfGradeBtn} ${styles.selfGradeIncorrect} ${ua?.isCorrect === false && !ua?.isPartial ? styles.selfGradeActive : ""}`}
                          aria-label={`Mark question ${q.number} incorrect`}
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
      {showResults && (
        <details className={styles.feedbackSection}>
          <summary className={styles.feedbackSummary}>Help improve future exams (optional)</summary>
          <h3 className={styles.feedbackSectionTitle}>Accuracy Report</h3>
          {feedbackSubmitted ? (
            <p className={styles.feedbackSectionDesc}>
              Thanks. Your feedback helps improve future exam predictions.
            </p>
          ) : (
            <>
              <p className={styles.feedbackSectionDesc}>
                After your real exam, check which generated questions matched topics or formats that actually appeared. This data improves prediction accuracy.
              </p>
              <div className={styles.feedbackQuestionList}>
                {exam.questions.map((q) => {
                  const isChecked = !!questionOverlaps[q.number];
                  return (
                    <div key={q.number} className={styles.feedbackQuestionItem}>
                      <div className={styles.feedbackQuestionRow}>
                        <input
                          type="checkbox"
                          id={`overlap-${q.number}`}
                          checked={isChecked}
                          onChange={() => handleToggleOverlap(q.number)}
                          className={styles.feedbackCheckbox}
                        />
                        <label htmlFor={`overlap-${q.number}`} className={styles.feedbackQuestionLabel}>
                          <strong>Q{q.number}:</strong> {q.question.substring(0, 70)}…
                        </label>
                      </div>
                      {isChecked && (
                        <input
                          type="text"
                          aria-label={`Similarity note for question ${q.number}`}
                          placeholder="How similar? (e.g. same concept, different numbers)"
                          value={comments[q.number] || ""}
                          onChange={(e) => handleCommentChange(q.number, e.target.value)}
                          className={styles.feedbackCommentInput}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className={styles.feedbackFooter}>
                <div className={styles.feedbackScoreRow}>
                  <span className={styles.feedbackScoreLabel}>Overall match:</span>
                  <select
                    aria-label="Overall match with your real exam"
                    value={overallScore}
                    onChange={(e) => setOverallScore(Number(e.target.value))}
                    className={styles.feedbackSelect}
                  >
                    <option value={5}>5: Excellent</option>
                    <option value={4}>4: Good</option>
                    <option value={3}>3: Moderate</option>
                    <option value={2}>2: Low</option>
                    <option value={1}>1: No match</option>
                  </select>
                </div>
                <button
                  onClick={handleFeedbackSubmit}
                  disabled={submitting}
                  className={`${styles.primaryBtn} ${styles.feedbackSubmitBtn}`}
                >
                  {submitting ? "Submitting…" : "Submit report"}
                </button>
              </div>
              {feedbackError && <p className={styles.feedbackError} role="alert">{feedbackError}</p>}
            </>
          )}
        </details>
      )}
      </div>
    </section>
  );
}
