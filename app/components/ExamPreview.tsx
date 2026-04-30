import styles from "../page.module.css";
import { GeneratedExam } from "@/lib/gemini/client";

interface ExamPreviewProps {
  exam: GeneratedExam;
  onExportPDF: () => void;
  onStartTaking: () => void;
  insufficientQuestions?: boolean;
}

export default function ExamPreview({ exam, onExportPDF, onStartTaking, insufficientQuestions }: ExamPreviewProps) {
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
          <button onClick={onExportPDF} className={styles.secondaryBtn}>Export PDF</button>
          <button onClick={onStartTaking} className={styles.primaryBtn}>Take Exam</button>
        </div>
      </div>

      <div className={styles.questions}>
        {exam.questions.map((q) => (
          <article key={q.number} className={styles.question}>
            <header className={styles.qHead}>
              <span className={styles.qNum}>Q{q.number}</span>
              <span className={styles.qPts}>{q.points} pts</span>
            </header>

            <p className={styles.qText}>{q.question}</p>

            {q.options && (
              <div className={styles.options}>
                {q.options.map((opt, i) => (
                  <div key={i} className={styles.option}>{opt}</div>
                ))}
              </div>
            )}

            <details className={styles.solutionDetails}>
              <summary>Show solution</summary>
              <div className={styles.solutionContent}>
                <p className={styles.solutionText}>{q.solution}</p>
                <div className={styles.rationale}>
                  <span className={styles.rationaleLabel}>Why this question?</span>
                  <p>{q.rationalization}</p>
                </div>
              </div>
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}
