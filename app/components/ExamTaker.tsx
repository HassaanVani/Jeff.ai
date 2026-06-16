"use client";

import { useRef, useEffect } from "react";
import styles from "../page.module.css";
import { GeneratedExam } from "@/lib/gemini/client";
import { UserAnswer } from "../types";
import MathRenderer from "./MathRenderer";

interface ExamTakerProps {
  exam: GeneratedExam;
  userAnswers: UserAnswer[];
  showResults: boolean;
  timeLeft: number | null;
  onUpdateAnswer: (questionNum: number, answer: string) => void;
  onSubmit: () => void;
  onSelfGrade: (questionNum: number, grade: "correct" | "partial" | "incorrect") => void;
  onBack: () => void;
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
  onUpdateAnswer, onSubmit, onSelfGrade, onBack,
}: ExamTakerProps) {
  const questionRefs = useRef<Map<number, HTMLElement>>(new Map());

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
