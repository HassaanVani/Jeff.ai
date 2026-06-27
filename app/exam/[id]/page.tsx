"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import styles from "../../page.module.css";
import { GeneratedExam } from "@/lib/gemini/client";
import { getSavedExams } from "@/lib/storage";
import { exportPDF } from "@/lib/pdf";
import { UserAnswer } from "../../types";
import ExamPreview from "../../components/ExamPreview";
import ExamTaker from "../../components/ExamTaker";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db, auth, isFirebaseConfigured } from "@/lib/firebase";
import { onAuthStateChanged, User } from "firebase/auth";

interface PageProps {
  params: Promise<{ id: string }>;
}

function parseTimeLimit(timeLimit: string): number {
  const match = timeLimit.match(/(\d+)\s*(minute|min|hour|hr)/i);
  if (!match) return 60 * 60;
  const value = parseInt(match[1]);
  const unit = match[2].toLowerCase();
  if (unit.startsWith("hour") || unit.startsWith("hr")) return value * 3600;
  return value * 60;
}

export default function ExamPage({ params }: PageProps) {
  const resolvedParams = React.use(params);
  const id = resolvedParams.id;

  const [exam, setExam] = useState<GeneratedExam | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<"exam" | "taking">("exam");
  const [userAnswers, setUserAnswers] = useState<UserAnswer[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const timerInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const [user, setUser] = useState<User | null>(null);

  // Monitor auth state
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsubscribe();
  }, []);

  // Automatically register shared exam in user's personal history when visited
  useEffect(() => {
    async function syncToUserHistory() {
      if (isFirebaseConfigured && db && user && exam && id) {
        try {
          const historyRef = doc(db, "users", user.uid, "exams", id);
          const historySnap = await getDoc(historyRef);
          if (!historySnap.exists()) {
            const entry = {
              id,
              title: exam.title,
              date: new Date().toISOString(),
              questionCount: exam.questions.length,
              totalPoints: exam.totalPoints,
              timeLimit: exam.timeLimit,
              exam,
            };
            await setDoc(historyRef, entry);
            console.log(`Synced shared exam ${id} to user history`);
          }
        } catch (err) {
          console.error("Failed to sync shared exam to history:", err);
        }
      }
    }
    syncToUserHistory();
  }, [user, exam, id]);

  // Load shared exam on mount
  useEffect(() => {
    async function fetchExam() {
      try {
        setLoading(true);
        setError(null);

        // Try fetching from Firestore first if configured
        if (isFirebaseConfigured && db) {
          const docRef = doc(db, "exams", id);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            setExam(data.exam as GeneratedExam);
            setLoading(false);
            return;
          }
        }

        // Fallback to local storage (e.g. if offline or not configured)
        const saved = await getSavedExams();
        const found = saved.find((e) => e.id === id);
        if (found) {
          setExam(found.exam);
        } else {
          setError("Practice exam not found. Verify the link is correct or try creating a new one.");
        }
      } catch (err) {
        console.error("Error fetching shared exam:", err);
        setError("Failed to load the practice exam. Please try again later.");
      } finally {
        setLoading(false);
      }
    }

    if (id) {
      fetchExam();
    }
  }, [id]);

  // Exam countdown timer logic
  useEffect(() => {
    if (state !== "taking" || timeLeft === null || showResults) {
      if (timerInterval.current) clearInterval(timerInterval.current);
      return;
    }
    timerInterval.current = setInterval(() => {
      setTimeLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => {
      if (timerInterval.current) clearInterval(timerInterval.current);
    };
  }, [state, timeLeft, showResults]);

  const startTakingExam = () => {
    if (!exam) return;
    setUserAnswers(
      exam.questions.map((q) => ({
        questionNum: q.number,
        answer: "",
      }))
    );
    setShowResults(false);
    setTimeLeft(parseTimeLimit(exam.timeLimit));
    setState("taking");
  };

  const updateAnswer = (qNum: number, answer: string) => {
    setUserAnswers((prev) =>
      prev.map((ua) => (ua.questionNum === qNum ? { ...ua, answer } : ua))
    );
  };

  const submitExam = () => {
    setShowResults(true);
  };

  const selfGrade = (questionNum: number, grade: "correct" | "partial" | "incorrect") => {
    setUserAnswers((prev) =>
      prev.map((ua) =>
        ua.questionNum === questionNum
          ? { ...ua, isCorrect: grade === "correct", isPartial: grade === "partial" }
          : ua
      )
    );
  };

  if (loading) {
    return (
      <div className={styles.app}>
        <header className={styles.header}>
          <a href="/" className={styles.brand}>
            <Image src="/JEFF_transparent-removebg-preview.png" alt="JEFF" width={28} height={28} />
            <span>JEFF</span>
          </a>
        </header>
        <main className={styles.main} style={{ justifyContent: "center", alignItems: "center" }}>
          <div className={styles.title}>Loading Practice Exam...</div>
        </main>
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div className={styles.app}>
        <header className={styles.header}>
          <a href="/" className={styles.brand}>
            <Image src="/JEFF_transparent-removebg-preview.png" alt="JEFF" width={28} height={28} />
            <span>JEFF</span>
          </a>
        </header>
        <main className={styles.main} style={{ justifyContent: "center", alignItems: "center", padding: "var(--space-6)" }}>
          <div className={styles.title} style={{ color: "var(--error)", marginBottom: "var(--space-3)" }}>Error</div>
          <p style={{ color: "var(--text-secondary)", textAlign: "center", maxWidth: "480px", marginBottom: "var(--space-5)" }}>
            {error || "Could not retrieve practice exam data."}
          </p>
          <a href="/" className={styles.primaryBtn} style={{ textDecoration: "none" }}>Go to JEFF Homepage</a>
        </main>
      </div>
    );
  }

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <a href="/" className={styles.brand}>
          <Image src="/JEFF_transparent-removebg-preview.png" alt="JEFF" width={28} height={28} />
          <span>JEFF</span>
        </a>
        <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
          <span style={{ fontSize: "0.75rem", background: "rgba(249, 115, 22, 0.15)", color: "var(--accent)", padding: "var(--space-1) var(--space-2)", borderRadius: "var(--radius-sm)", fontWeight: 500 }}>
            Shared Exam
          </span>
          <a href="/" className={styles.newBtn} style={{ textDecoration: "none" }}>Create Yours</a>
        </div>
      </header>

      <main className={styles.main}>
        {state === "exam" ? (
          <ExamPreview
            exam={exam}
            onExportPDF={() => exportPDF(exam)}
            onStartTaking={startTakingExam}
          />
        ) : (
          <ExamTaker
            exam={exam}
            userAnswers={userAnswers}
            showResults={showResults}
            timeLeft={timeLeft}
            onUpdateAnswer={updateAnswer}
            onSubmit={submitExam}
            onSelfGrade={selfGrade}
            onBack={() => setState("exam")}
          />
        )}
      </main>
    </div>
  );
}
