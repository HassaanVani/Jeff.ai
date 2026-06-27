"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Image from "next/image";
import styles from "./page.module.css";
import { AnalysisResult, GeneratedExam } from "@/lib/gemini/client";
import { 
  saveExam, 
  getSavedExams, 
  loadExam, 
  deleteExam, 
  updateExamScore, 
  migrateLocalExams,
  SavedExam 
} from "@/lib/storage";
import { exportPDF } from "@/lib/pdf";
import { AppState, UploadedFile, FileData, UserAnswer } from "./types";
import FileUpload from "./components/FileUpload";
import ProgressBar from "./components/ProgressBar";
import AnalysisView from "./components/AnalysisView";
import ExamPreview from "./components/ExamPreview";
import ExamTaker from "./components/ExamTaker";
import { db, auth, isFirebaseConfigured } from "@/lib/firebase";
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut, User } from "firebase/auth";
import { doc, updateDoc, onSnapshot } from "firebase/firestore";

const ACCEPTED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const isStripeConfiguredOnClient = !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

function parseTimeLimit(timeLimit: string): number {
  const match = timeLimit.match(/(\d+)\s*(minute|min|hour|hr)/i);
  if (!match) return 60 * 60;
  const value = parseInt(match[1]);
  const unit = match[2].toLowerCase();
  if (unit.startsWith("hour") || unit.startsWith("hr")) return value * 3600;
  return value * 60;
}

export default function Home() {
  const [state, setState] = useState<AppState>("ready");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [fileData, setFileData] = useState<FileData[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [exam, setExam] = useState<GeneratedExam | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [insufficientQuestions, setInsufficientQuestions] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [fastMode, setFastMode] = useState(false);
  const [numQuestions, setNumQuestions] = useState(10);
  const [userAnswers, setUserAnswers] = useState<UserAnswer[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [apiComplete, setApiComplete] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [savedExams, setSavedExams] = useState<SavedExam[]>([]);
  const [currentExamId, setCurrentExamId] = useState<string | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const preLoadingStateRef = useRef<AppState>("ready");
  const timerInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [userProfile, setUserProfile] = useState<{ role: string; generationsCount: number } | null>(null);

  // Load auth state on mount
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthLoading(false);
      return;
    }
    
    let unsubProfile: (() => void) | null = null;
    
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (u) {
        // Run migration from localStorage on first sign in
        try {
          await migrateLocalExams(u.uid);
        } catch (err) {
          console.error("Failed to migrate local history:", err);
        }

        // Listen to Firestore profile updates
        if (db) {
          unsubProfile = onSnapshot(doc(db, "users", u.uid), (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data();
              setUserProfile({
                role: data.role || "free",
                generationsCount: data.generationsCount || 0
              });
            } else {
              setUserProfile({ role: "free", generationsCount: 0 });
            }
          });
        }
      } else {
        setUserProfile(null);
        if (unsubProfile) {
          unsubProfile();
          unsubProfile = null;
        }
      }
      setUser(u);
      setAuthLoading(false);
    });

    return () => {
      unsubscribe();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  // Handle mock checkout redirect parameter
  useEffect(() => {
    if (user && db) {
      const params = new URLSearchParams(window.location.search);
      if (params.get("mock_checkout") === "success") {
        const userRef = doc(db, "users", user.uid);
        updateDoc(userRef, { role: "pro" }).then(() => {
          // Clean parameters from address URL
          window.history.replaceState({}, document.title, window.location.pathname);
        });
      }
    }
  }, [user]);

  // Load saved exams when user or authLoading state changes
  useEffect(() => {
    async function loadHistory() {
      const history = await getSavedExams(user?.uid);
      setSavedExams(history);
    }
    if (!authLoading) {
      loadHistory();
    }
  }, [user, authLoading]);

  const handleLogin = async () => {
    if (!auth) return;
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error("Login failed:", err);
      setError("Failed to sign in. Please try again.");
    }
  };

  const handleLogout = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      setExam(null);
      setAnalysis(null);
      setState("ready");
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  const handleSubscribe = async () => {
    setError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers,
        body: JSON.stringify({ email: user?.email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to initiate checkout");
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleManageBilling = async () => {
    setError(null);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/portal", {
        method: "POST",
        headers,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to launch billing portal");
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (auth && auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        headers["Authorization"] = `Bearer ${token}`;
      } catch (err) {
        console.error("Failed to fetch auth ID token:", err);
      }
    }
    return headers;
  };

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Exam countdown timer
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

  // --- File handling ---

  const processFiles = useCallback((newFiles: FileList | File[]) => {
    const fileArray = Array.from(newFiles).filter(
      (f) => ACCEPTED_TYPES.includes(f.type) && f.size < 20 * 1024 * 1024
    );
    const processed = fileArray.map((file) => {
      const id = `${file.name}-${Date.now()}-${Math.random()}`;
      let preview: string | undefined;
      if (file.type.startsWith("image/")) {
        preview = URL.createObjectURL(file);
        blobUrlsRef.current.add(preview);
      }
      return { id, file, preview };
    });
    setFiles((prev) => [...prev, ...processed].slice(0, 30));
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files.length > 0) processFiles(e.dataTransfer.files);
  }, [processFiles]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) processFiles(e.target.files);
  }, [processFiles]);

  const removeFile = (id: string) => {
    setFiles((prev) => {
      const file = prev.find((f) => f.id === id);
      if (file?.preview) {
        URL.revokeObjectURL(file.preview);
        blobUrlsRef.current.delete(file.preview);
      }
      return prev.filter((f) => f.id !== id);
    });
  };

  const convertFilesToBase64 = (uploadedFiles: UploadedFile[]): Promise<FileData[]> => {
    return Promise.all(
      uploadedFiles.map(
        (uf) =>
          new Promise<FileData>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = reader.result as string;
              const base64 = dataUrl.split(",")[1];
              resolve({ base64, mimeType: uf.file.type, name: uf.file.name });
            };
            reader.onerror = () => reject(new Error(`Failed to read ${uf.file.name}`));
            reader.readAsDataURL(uf.file);
          })
      )
    );
  };

  // --- Shared API call setup (deduplicates analyze + quick-generate) ---

  const prepareApiCall = async (
    loadingState: "analyzing" | "generating",
    fallbackState: AppState
  ): Promise<{ converted: FileData[]; signal: AbortSignal } | null> => {
    if (files.length === 0) return null;
    preLoadingStateRef.current = fallbackState;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setState(loadingState);
    setError(null);
    const converted = await convertFilesToBase64(files);
    setFileData(converted);
    return { converted, signal: controller.signal };
  };

  const finishApiCall = (callback: () => void) => {
    setApiComplete(true);
    setTimeout(() => {
      callback();
      setApiComplete(false);
    }, 500);
  };

  const handleApiError = (err: unknown, fallbackState: AppState) => {
    if (err instanceof DOMException && err.name === "AbortError") return;
    setError(err instanceof Error ? err.message : "Something went wrong");
    setState(fallbackState);
  };

  // --- Handlers ---

  const handleCancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setState(preLoadingStateRef.current);
  }, []);

  const handleAnalyze = async () => {
    const prep = await prepareApiCall("analyzing", "ready");
    if (!prep) return;
    try {
      const headers = await getAuthHeaders();
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers,
        body: JSON.stringify({ files: prep.converted, fastMode }),
        signal: prep.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Analysis failed");

      finishApiCall(() => {
        setAnalysis(data.analysis);
        if (data.analysis.detectedQuestionCount) {
          setNumQuestions(data.analysis.detectedQuestionCount);
        }
        setState("analysis");
      });
    } catch (err) {
      handleApiError(err, "ready");
    }
  };

  const handleQuickGenerate = async () => {
    const prep = await prepareApiCall("generating", "ready");
    if (!prep) return;
    try {
      const headers = await getAuthHeaders();
      const response = await fetch("/api/generate", {
        method: "POST",
        headers,
        body: JSON.stringify({ files: prep.converted, skipAnalysis: true, fastMode, options: { numQuestions } }),
        signal: prep.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed");

      finishApiCall(async () => {
        setExam(data.exam);
        if (data.analysis) setAnalysis(data.analysis);
        if (data.validation?.insufficientQuestions) {
          setInsufficientQuestions(true);
        }
        const id = await saveExam(data.exam, user?.uid);
        setCurrentExamId(id);
        const history = await getSavedExams(user?.uid);
        setSavedExams(history);
        setState("exam");
      });
    } catch (err) {
      handleApiError(err, "ready");
    }
  };

  const handleGenerate = async () => {
    if (!analysis || fileData.length === 0) return;
    preLoadingStateRef.current = "analysis";
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setState("generating");
    setError(null);

    try {
      const headers = await getAuthHeaders();
      const response = await fetch("/api/generate", {
        method: "POST",
        headers,
        body: JSON.stringify({ files: fileData, analysis, fastMode, options: { numQuestions } }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed");

      finishApiCall(async () => {
        setExam(data.exam);
        if (data.validation?.insufficientQuestions) {
          setInsufficientQuestions(true);
        }
        const id = await saveExam(data.exam, user?.uid);
        setCurrentExamId(id);
        const history = await getSavedExams(user?.uid);
        setSavedExams(history);
        setState("exam");
      });
    } catch (err) {
      handleApiError(err, "analysis");
    }
  };

  const handleReset = () => {
    if (state !== "ready" && !window.confirm("Start over? Your current progress will be lost.")) {
      return;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    blobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    blobUrlsRef.current.clear();
    setState("ready");
    setFiles([]);
    setFileData([]);
    setAnalysis(null);
    setExam(null);
    setError(null);
    setInsufficientQuestions(false);
    setFastMode(false);
    setUserAnswers([]);
    setShowResults(false);
    setCurrentExamId(null);
    setApiComplete(false);
    getSavedExams(user?.uid).then((history) => setSavedExams(history));
  };

  const handleLoadExam = async (id: string) => {
    setState("ready");
    setError(null);
    try {
      const loaded = await loadExam(id, user?.uid);
      if (!loaded) throw new Error("Exam not found");
      setExam(loaded);
      setCurrentExamId(id);
      setUserAnswers([]);
      setShowResults(false);
      setState("exam");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteExam = async (id: string) => {
    await deleteExam(id, user?.uid);
    const history = await getSavedExams(user?.uid);
    setSavedExams(history);
  };

  // --- Exam-taking ---

  const startTakingExam = () => {
    if (!exam) return;
    setUserAnswers(exam.questions.map((q) => ({ questionNum: q.number, answer: "" })));
    setShowResults(false);
    setTimeLeft(parseTimeLimit(exam.timeLimit));
    setState("taking");
  };

  const updateAnswer = (questionNum: number, answer: string) => {
    setUserAnswers((prev) =>
      prev.map((a) => (a.questionNum === questionNum ? { ...a, answer } : a))
    );
  };

  const submitExam = useCallback(() => {
    if (!exam) return;
    setUserAnswers((prev) => {
      const graded = prev.map((ua) => {
        const q = exam.questions.find((x) => x.number === ua.questionNum);
        if (!q || q.type !== "multiple-choice" || !q.options) return ua;
        const correctLetter = q.solution.match(/^([A-D])/i)?.[1]?.toUpperCase();
        return { ...ua, isCorrect: correctLetter === ua.answer.toUpperCase() };
      });

      if (currentExamId) {
        const correct = graded.filter((a) => a.isCorrect === true).length;
        const gradeTotal = graded.filter((a) => a.isCorrect !== undefined).length;
        updateExamScore(currentExamId, correct, 0, gradeTotal, user?.uid).then(() => {
          getSavedExams(user?.uid).then((history) => setSavedExams(history));
        });
      }
      return graded;
    });
    setShowResults(true);
  }, [exam, currentExamId, user]);

  const selfGrade = (questionNum: number, grade: "correct" | "partial" | "incorrect") => {
    setUserAnswers((prev) => {
      const updated = prev.map((a) =>
        a.questionNum === questionNum
          ? { ...a, isCorrect: grade === "correct", isPartial: grade === "partial" }
          : a
      );
      if (currentExamId) {
        const correct = updated.filter((a) => a.isCorrect === true && !a.isPartial).length;
        const partial = updated.filter((a) => a.isPartial === true).length;
        const total = updated.filter((a) => a.isCorrect !== undefined).length;
        updateExamScore(currentExamId, correct, partial, total, user?.uid).then(() => {
          getSavedExams(user?.uid).then((history) => setSavedExams(history));
        });
      }
      return updated;
    });
  };

  // --- Render ---

  if (isFirebaseConfigured && authLoading) {
    return (
      <div className={styles.app} style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh" }}>
        <div style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>Initializing JEFF...</div>
      </div>
    );
  }

  if (isFirebaseConfigured && !user) {
    return (
      <div className={styles.app} style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", padding: "var(--space-6)" }}>
        <div style={{
          maxWidth: "420px",
          width: "100%",
          background: "var(--bg-secondary)",
          border: "1px solid var(--border-subtle)",
          borderRadius: "var(--radius-md)",
          padding: "var(--space-8)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "var(--space-6)",
          textAlign: "center"
        }}>
          <Image src="/JEFF_transparent-removebg-preview.png" alt="JEFF" width={80} height={80} />
          <div>
            <h1 style={{ fontSize: "1.8rem", fontWeight: 700, margin: "0 0 var(--space-2) 0", color: "var(--text-primary)" }}>JEFF</h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", margin: 0 }}>Joint Exam Forecasting Framework</p>
          </div>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", textAlign: "left", width: "100%", background: "rgba(255,255,255,0.02)", padding: "var(--space-4)", borderRadius: "var(--radius-sm)", border: "1px solid rgba(255,255,255,0.05)" }}>
            <div style={{ display: "flex", gap: "var(--space-3)", fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
              <span>🎯</span>
              <span><strong>Forecast Exam Topics</strong> — Extract topic distributions and style fingerprints from course syllabi and slides.</span>
            </div>
            <div style={{ display: "flex", gap: "var(--space-3)", fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
              <span>📝</span>
              <span><strong>Practice & Simulate</strong> — Interactive testing simulator with auto-graded MCQs and self-grading feedback.</span>
            </div>
            <div style={{ display: "flex", gap: "var(--space-3)", fontSize: "0.8125rem", color: "var(--text-secondary)" }}>
              <span>🚀</span>
              <span><strong>Share Practice Tests</strong> — Generate viral public links to share custom study exams with classmates.</span>
            </div>
          </div>

          <button 
            onClick={handleLogin} 
            className={styles.primaryBtn} 
            style={{ width: "100%", padding: "var(--space-3)", display: "flex", justifyContent: "center", alignItems: "center", gap: "var(--space-2)", fontSize: "0.875rem" }}
          >
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <button className={styles.brand} onClick={handleReset}>
          <Image src="/JEFF_transparent-removebg-preview.png" alt="JEFF" width={28} height={28} />
          <span>JEFF</span>
        </button>
        <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
          {state !== "ready" && (
            <button onClick={handleReset} className={styles.newBtn}>New</button>
          )}
          {user && (
            <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "center" }}>
              {user.photoURL && (
                <Image
                  src={user.photoURL}
                  alt={user.displayName || "User"}
                  width={24}
                  height={24}
                  style={{ borderRadius: "50%" }}
                />
              )}
              <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                {user.displayName || user.email}
                {userProfile?.role === "pro" && (
                  <span style={{
                    fontSize: "0.5625rem",
                    fontWeight: 700,
                    background: "linear-gradient(45deg, var(--accent-primary), #ff007f)",
                    color: "white",
                    padding: "1px 6px",
                    borderRadius: "10px",
                    letterSpacing: "0.05em"
                  }}>
                    PRO
                  </span>
                )}
              </span>
              {userProfile?.role === "pro" ? (
                <button onClick={handleManageBilling} className={styles.newBtn} style={{ fontSize: "0.6875rem", padding: "var(--space-1) var(--space-2)" }}>
                  Billing
                </button>
              ) : (
                <button onClick={handleSubscribe} className={styles.newBtn} style={{ fontSize: "0.6875rem", padding: "var(--space-1) var(--space-2)", background: "rgba(255,105,180,0.1)", borderColor: "rgba(255,105,180,0.3)", color: "var(--accent-primary)" }}>
                  Go Pro
                </button>
              )}
              <button onClick={handleLogout} className={styles.newBtn} style={{ fontSize: "0.6875rem", padding: "var(--space-1) var(--space-2)" }}>
                Logout
              </button>
            </div>
          )}
        </div>
      </header>

      {error && (
        <div className={styles.errorBar}>
          <span>{error}</span>
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      <div className={styles.dashboardContainer}>
        {/* Sidebar History Navigation */}
        {user && savedExams.length > 0 && (
          <aside className={styles.sidebar}>
            <div style={{ padding: "var(--space-4) var(--space-5)", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "0.75rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)" }}>
                Previous Exams
              </span>
              <button 
                onClick={handleReset} 
                className={styles.newBtn} 
                style={{ fontSize: "0.6875rem", padding: "var(--space-1) var(--space-2)" }}
                title="Create new exam"
              >
                + New
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {savedExams.map((s) => (
                <div 
                  key={s.id} 
                  className={`${styles.sidebarItem} ${currentExamId === s.id ? styles.sidebarItemActive : ""}`}
                >
                  <button
                    style={{
                      flex: 1,
                      textAlign: "left",
                      background: "none",
                      border: "none",
                      color: "inherit",
                      padding: 0,
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: "2px",
                      overflow: "hidden"
                    }}
                    onClick={() => handleLoadExam(s.id)}
                  >
                    <span style={{ 
                      fontSize: "0.8125rem", 
                      fontWeight: 500, 
                      color: currentExamId === s.id ? "var(--accent-primary)" : "var(--text-primary)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      width: "100%"
                    }}>
                      {s.title}
                    </span>
                    <span style={{ fontSize: "0.6875rem", color: "var(--text-muted)" }}>
                      {s.questionCount} q {s.lastScore ? `| Score: ${s.lastScore.correct}/${s.lastScore.total}` : ""}
                    </span>
                  </button>
                  <button
                    onClick={() => handleDeleteExam(s.id)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      padding: "var(--space-1)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                    title="Delete"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </aside>
        )}

        <main className={styles.main}>
          {state === "ready" && isStripeConfiguredOnClient && userProfile?.role === "free" && userProfile?.generationsCount === 1 && (
            <div style={{
              background: "rgba(255,105,180,0.05)",
              borderBottom: "1px solid rgba(255,105,180,0.15)",
              color: "var(--text-secondary)",
              padding: "var(--space-3) var(--space-6)",
              textAlign: "center",
              fontSize: "0.75rem",
              fontWeight: 500,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: "var(--space-2)"
            }}>
              <span>🎁 You've used 1 of your 2 free exam generations.</span>
              <button 
                onClick={handleSubscribe} 
                style={{ 
                  background: "none", 
                  border: "none", 
                  color: "var(--accent-primary)", 
                  textDecoration: "underline", 
                  cursor: "pointer", 
                  fontWeight: 600,
                  padding: 0 
                }}
              >
                Upgrade to Pro for unlimited access →
              </button>
            </div>
          )}

          {state === "ready" && (
            isStripeConfiguredOnClient && userProfile?.role === "free" && userProfile?.generationsCount >= 2 ? (
              <div style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "var(--space-8) var(--space-6)",
                gap: "var(--space-6)",
                textAlign: "center",
                maxWidth: "480px",
                margin: "40px auto"
              }}>
                <div style={{
                  fontSize: "3rem",
                  background: "rgba(255,105,180,0.1)",
                  width: "80px",
                  height: "80px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: "50%",
                  color: "var(--accent-primary)"
                }}>
                  🔒
                </div>
                <div>
                  <h2 style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: "var(--space-2)" }}>Upgrade to JEFF Pro</h2>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.875rem", lineHeight: 1.6 }}>
                    You have used both of your free practice exam forecasts. Upgrade to Pro for unlimited forecasting, full-style simulations, and detailed step-by-step solutions.
                  </p>
                </div>

                <div style={{
                  width: "100%",
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--space-5)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-3)",
                  textAlign: "left"
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                    <span style={{ color: "var(--accent-primary)", fontWeight: "bold" }}>✓</span>
                    <span style={{ fontSize: "0.8125rem", color: "var(--text-primary)" }}>Unlimited Exam Generations</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                    <span style={{ color: "var(--accent-primary)", fontWeight: "bold" }}>✓</span>
                    <span style={{ fontSize: "0.8125rem", color: "var(--text-primary)" }}>Premium Style Analysis</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                    <span style={{ color: "var(--accent-primary)", fontWeight: "bold" }}>✓</span>
                    <span style={{ fontSize: "0.8125rem", color: "var(--text-primary)" }}>Priority Generation Speed</span>
                  </div>
                </div>

                <button
                  onClick={handleSubscribe}
                  className={styles.primaryBtn}
                  style={{
                    width: "100%",
                    padding: "var(--space-3) var(--space-6)",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    background: "linear-gradient(45deg, var(--accent-primary), #ff007f)",
                    border: "none",
                    boxShadow: "0 4px 14px rgba(255, 0, 127, 0.2)"
                  }}
                >
                  Unlock Unlimited Generations — $9.99/mo
                </button>
              </div>
            ) : (
              <FileUpload
                files={files}
                isDragActive={isDragActive}
                savedExams={savedExams}
                fastMode={fastMode}
                onDrop={handleDrop}
                onDragOver={(e) => { e.preventDefault(); setIsDragActive(true); }}
                onDragLeave={() => setIsDragActive(false)}
                onFileInput={handleFileInput}
                onRemoveFile={removeFile}
                onAnalyze={handleAnalyze}
                onQuickGenerate={handleQuickGenerate}
                onFastModeChange={setFastMode}
                onLoadExam={handleLoadExam}
                onDeleteExam={handleDeleteExam}
              />
            )
          )}

          {(state === "analyzing" || state === "generating") && (
            <ProgressBar
              phase={state}
              completed={apiComplete}
              onCancel={handleCancel}
            />
          )}

          {state === "analysis" && analysis && (
            <AnalysisView
              analysis={analysis}
              numQuestions={numQuestions}
              onNumQuestionsChange={setNumQuestions}
              onGenerate={handleGenerate}
            />
          )}

          {state === "exam" && exam && (
            <ExamPreview
              exam={exam}
              onExportPDF={() => exportPDF(exam)}
              onStartTaking={startTakingExam}
              insufficientQuestions={insufficientQuestions}
              examId={currentExamId}
            />
          )}

          {state === "taking" && exam && (
            <ExamTaker
              exam={exam}
              userAnswers={userAnswers}
              showResults={showResults}
              timeLeft={timeLeft}
              onUpdateAnswer={updateAnswer}
              onSubmit={submitExam}
              onSelfGrade={selfGrade}
              onBack={() => setState("exam")}
              examId={currentExamId}
            />
          )}
        </main>
      </div>

    </div>
  );
}
