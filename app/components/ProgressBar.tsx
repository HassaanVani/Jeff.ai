"use client";

import { useState, useEffect } from "react";
import styles from "../page.module.css";

interface ProgressBarProps {
  phase: "analyzing" | "generating";
  completed: boolean;
  onCancel: () => void;
}

export default function ProgressBar({ phase, completed, onCancel }: ProgressBarProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (completed) return;
    const startedAt = Date.now();
    const interval = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 200);
    return () => clearInterval(interval);
  }, [phase, completed]);

  const label = completed ? "Finishing up…" : phase === "analyzing" ? "Analyzing materials…" : "Generating your exam…";
  const elapsedLabel = elapsed < 60 ? `${Math.floor(elapsed)}s elapsed` : `${Math.floor(elapsed / 60)}m ${Math.floor(elapsed % 60)}s elapsed`;

  return (
    <section className={styles.loadingSection}>
      <div className={styles.progressContainer}>
        <div className={styles.progressHeader}>
          <span className={styles.progressLabel} role="status">{label}</span>
          <span className={styles.progressPct}>{completed ? "Done" : elapsedLabel}</span>
        </div>
        <div className={styles.progressTrack} aria-hidden="true">
          <div className={`${styles.progressFill} ${completed ? styles.progressComplete : styles.progressIndeterminate}`} />
        </div>
        <p className={styles.progressMsg}>This can take a few minutes. You can cancel and keep your uploaded files.</p>
        <button onClick={onCancel} className={styles.cancelBtn}>
          Cancel
        </button>
      </div>
    </section>
  );
}
