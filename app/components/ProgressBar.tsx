"use client";

import { useState, useEffect, useRef } from "react";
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
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const startTime = useRef(Date.now());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (completed) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      setProgress(100);
      setMessage("Done");
      return;
    }

    startTime.current = Date.now();
    const messages = STAGE_MESSAGES[phase];
    setMessage(messages[0]);

    intervalRef.current = setInterval(() => {
      const elapsed = (Date.now() - startTime.current) / 1000;
      // Asymptotic curve: fast early, decelerates, caps below 95%
      const timeConstant = phase === "analyzing" ? 15 : 25;
      const pct = 95 * (1 - Math.exp(-elapsed / timeConstant));
      setProgress(pct);

      const msgIndex = Math.min(
        Math.floor((pct / 95) * messages.length),
        messages.length - 1
      );
      setMessage(messages[msgIndex]);
    }, 200);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [phase, completed]);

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
