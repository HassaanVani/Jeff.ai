"use client";

import { useState, useEffect } from "react";
import styles from "../page.module.css";

const STAGE_MESSAGES: Record<string, string[]> = {
  analyzing: [
    "Reading documents…",
    "Extracting text and structure…",
    "Mapping topic distributions…",
    "Identifying question patterns…",
    "Building style profile…",
  ],
  generating: [
    "Loading analysis results…",
    "Matching question format and difficulty…",
    "Writing questions…",
    "Generating worked solutions…",
    "Validating and formatting…",
    "Finalizing exam…",
  ],
};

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

  const messages = STAGE_MESSAGES[phase];
  const timeConstant = phase === "analyzing" ? 15 : 25;
  const progress = completed ? 100 : 95 * (1 - Math.exp(-elapsed / timeConstant));
  const messageIndex = Math.min(
    Math.floor((progress / 95) * messages.length),
    messages.length - 1
  );
  const message = completed ? "Done" : messages[messageIndex];

  return (
    <section className={styles.loadingSection}>
      <div className={styles.progressContainer}>
        <div className={styles.progressHeader}>
          <span className={styles.progressLabel}>
            {phase === "analyzing" ? "Analyzing" : "Generating"}
          </span>
          <span className={styles.progressPct}>{Math.round(progress)}%</span>
        </div>
        <div className={styles.progressTrack}>
          <div
            className={styles.progressFill}
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className={styles.progressMsg}>{message}</p>
        <button onClick={onCancel} className={styles.cancelBtn}>
          Cancel
        </button>
      </div>
    </section>
  );
}
