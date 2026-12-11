import { useState } from "react";
import styles from "../page.module.css";
import { GeneratedExam } from "@/lib/gemini/client";
import MathRenderer from "./MathRenderer";
import { addDoc, collection } from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "@/lib/firebase";

interface ExamPreviewProps {
  exam: GeneratedExam;
  onExportPDF: () => Promise<void> | void;
  onStartTaking: () => void;
  insufficientQuestions?: boolean;
  saveStatus?: "saving" | "saved" | "device" | "error" | null;
  onRetrySave?: () => void;
}

export default function ExamPreview({ 
  exam, 
  onExportPDF, 
  onStartTaking, 
  insufficientQuestions,
  saveStatus,
  onRetrySave,
}: ExamPreviewProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [operationError, setOperationError] = useState<string | null>(null);

  const handleExport = async () => {
    setIsExporting(true);
    setOperationError(null);
    try {
      await onExportPDF();
    } catch (err) {
      console.error("PDF export failed:", err);
      setOperationError(err instanceof Error ? err.message : "PDF export failed");
    } finally {
      setIsExporting(false);
    }
  };

  const handleShare = async () => {
    setIsSharing(true);
    setCopySuccess(false);
    setOperationError(null);
    try {
      let link = shareLink;
      if (!link) {
        if (isFirebaseConfigured && db && auth?.currentUser) {
          const examRef = await addDoc(collection(db, "exams"), {
            exam,
            createdAt: new Date().toISOString(),
            createdBy: auth.currentUser.uid,
          });
          link = `${window.location.origin}/exam/${examRef.id}`;
        } else {
          throw new Error("Sign in to share an exam link.");
        }
        setShareLink(link);
      }

      await navigator.clipboard.writeText(link);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (err) {
      console.error("Failed to share exam:", err);
      setOperationError(
        typeof err === "object" && err !== null && "code" in err && err.code === "permission-denied"
          ? "We couldn't create a share link. You can export a PDF instead. If this keeps happening, contact support."
          : err instanceof Error ? err.message : "Sharing failed"
      );
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <section className={styles.examSection}>
      {operationError && <div className={styles.warningBar}>{operationError}</div>}
      {Boolean(exam.unverifiedQuestionNumbers?.length) && (
        <div className={styles.warningBar} role="status">
          Independent solution checking was incomplete for questions {exam.unverifiedQuestionNumbers?.join(", ")}.
        </div>
      )}
      {saveStatus === "error" && onRetrySave && (
        <div className={styles.warningBar} role="alert">
          <span>This exam could not be saved. Keep this page open or export a PDF.</span>
          <button type="button" className={styles.inlineRetry} onClick={onRetrySave}>Retry save</button>
        </div>
      )}
      {insufficientQuestions && (
        <div className={styles.warningBar}>
          Note: We couldn&apos;t generate the full amount of requested questions while maintaining the original difficulty and style.
        </div>
      )}
      <div className={styles.examBar}>
        <div>
          <h2>{exam.title}</h2>
          <span className={styles.examMeta}>{exam.totalPoints} pts | {exam.timeLimit}</span>
          {saveStatus && saveStatus !== "error" && (
            <span className={styles.saveStatus} role="status">
              {saveStatus === "saving" ? "Saving exam…" :
                saveStatus === "saved" ? "Saved to history" : "Saved on this device"}
            </span>
          )}
        </div>
        <div className={styles.examActions}>
          <button 
            onClick={handleShare}
            className={`${styles.secondaryBtn} ${copySuccess ? styles.successBtn : ""}`}
            disabled={isSharing || isExporting}
            style={copySuccess ? { borderColor: "var(--accent)", color: "var(--accent)" } : {}}
          >
            {isSharing ? "Sharing..." : copySuccess ? "Link Copied! ✓" : "Share Exam"}
          </button>
          <button 
            onClick={handleExport} 
            className={styles.secondaryBtn}
            disabled={isExporting || isSharing}
          >
            {isExporting ? "Exporting..." : "Export PDF"}
          </button>
          <button onClick={onStartTaking} className={styles.primaryBtn} disabled={isExporting || isSharing || saveStatus === "saving"}>Take Exam</button>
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
