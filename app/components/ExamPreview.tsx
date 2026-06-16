import { useState } from "react";
import styles from "../page.module.css";
import { GeneratedExam } from "@/lib/gemini/client";
import MathRenderer from "./MathRenderer";

interface ExamPreviewProps {
  exam: GeneratedExam;
  onExportPDF: () => Promise<void> | void;
  onStartTaking: () => void;
  insufficientQuestions?: boolean;
}

export default function ExamPreview({ exam, onExportPDF, onStartTaking, insufficientQuestions }: ExamPreviewProps) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await onExportPDF();
    } catch (err) {
      console.error("PDF export failed:", err);
      alert("Failed to export PDF: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <section className={styles.examSection}>
      {insufficientQuestions && (
        <div className={styles.warningBar}>
          Note: We couldn't generate the full amount of requested questions while maintaining the original difficulty and style.
        </div>
      )}
      <div className={styles.examBar}>
        <div>
          <h2>{exam.title}</h2>
          <span className={styles.examMeta}>{exam.totalPoints} pts | {exam.timeLimit}</span>
        </div>
        <div className={styles.examActions}>
          <button 
            onClick={handleExport} 
            className={styles.secondaryBtn}
            disabled={isExporting}
          >
            {isExporting ? "Exporting..." : "Export PDF"}
          </button>
          <button onClick={onStartTaking} className={styles.primaryBtn} disabled={isExporting}>Take Exam</button>
        </div>
      </div>

      <div className={styles.questions}>
        {exam.questions.map((q) => (
          <article key={q.number} className={styles.question}>
            <header className={styles.qHead}>
              <span className={styles.qNum}>Q{q.number}</span>
              <span className={styles.qPts}>{q.points} pts</span>
            </header>

            <MathRenderer text={q.question} className={styles.qText} tagName="p" />

            {q.options && (
              <div className={styles.options}>
                {q.options.map((opt, i) => (
                  <MathRenderer key={i} text={opt} className={styles.option} tagName="div" />
                ))}
              </div>
            )}

            <details className={styles.solutionDetails}>
              <summary>Show solution</summary>
              <div className={styles.solutionContent}>
                <MathRenderer text={q.solution} className={styles.solutionText} tagName="p" />
                <div className={styles.rationale}>
                  <span className={styles.rationaleLabel}>Why this question?</span>
                  <MathRenderer text={q.rationalization} tagName="p" />
                </div>
              </div>
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}
