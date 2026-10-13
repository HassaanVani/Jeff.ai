"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./page.module.css";
import { AnalysisResult, GeneratedExam } from "@/lib/gemini/client";
import { 
  saveExamWithStatus,
  getSavedExams, 
  loadExam, 
  deleteExam, 
  updateExamScore, 
  migrateLocalExams,
  renameExam,
  upsertPracticeAttempt,
  SavedExam 
} from "@/lib/storage";
import { exportPDF } from "@/lib/pdf";
import { AppState, UploadedFile, FileData, UserAnswer } from "./types";
import FileUpload from "./components/FileUpload";
import ProgressBar from "./components/ProgressBar";
import AnalysisView from "./components/AnalysisView";
import ExamPreview from "./components/ExamPreview";
import ExamTaker from "./components/ExamTaker";
import PricingPanel from "./components/PricingPanel";
import { db, auth, isFirebaseConfigured } from "@/lib/firebase";
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import {
  ACCEPTED_FILE_TYPES,
  formatMegabytes,
  MAX_FILE_BYTES,
  MAX_TOTAL_FILE_BYTES,
  MAX_UPLOAD_FILES,
} from "@/lib/upload-limits";
import { clampQuestionCount, type ExamGuidance } from "@/lib/exam-guidance";
import { billingSnapshot, type CreditPackId } from "@/lib/billing";
import { readApiJson } from "@/lib/api-response";

const isBillingEnabled = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";
const isLocalDevelopment = process.env.NODE_ENV !== "production";

interface AppUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface UserProfile {
  role: string;
  generationsCount: number;
  freeGenerationsUsed?: number;
  generationCredits: number;
  successfulGenerations?: number;
}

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
  const [harderThanExpected, setHarderThanExpected] = useState(false);
  const [numQuestions, setNumQuestions] = useState(10);
  const [guidance, setGuidance] = useState<ExamGuidance>({});
  const [userAnswers, setUserAnswers] = useState<UserAnswer[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [apiComplete, setApiComplete] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [savedExams, setSavedExams] = useState<SavedExam[]>([]);
  const [currentExamId, setCurrentExamId] = useState<string | null>(null);
  const [currentAttemptId, setCurrentAttemptId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saving" | "saved" | "device" | "error" | null>(null);
  const pendingGenerationRef = useRef<{
    exam: GeneratedExam;
    blueprint?: import("@/lib/jeff/types").ExamBlueprint;
    trace?: import("@/lib/jeff/types").GenerationTrace;
  } | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const preLoadingStateRef = useRef<AppState>("ready");
  const timerInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const [user, setUser] = useState<AppUser | null>(isLocalDevelopment ? {
    uid: "local-dev-user",
    displayName: "Local Developer",
    email: "local@jeff.ai",
    photoURL: null,
  } : null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured && !!auth && !isLocalDevelopment);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(isLocalDevelopment ? {
    role: isBillingEnabled ? "member" : "pro",
    generationsCount: 0,
    freeGenerationsUsed: 0,
    generationCredits: 0,
  } : null);
  const [profileStatus, setProfileStatus] = useState<"loading" | "ready" | "error">(isLocalDevelopment ? "ready" : "loading");
  const [profileRetryKey, setProfileRetryKey] = useState(0);
  const [showPricing, setShowPricing] = useState(false);
  const [purchasing, setPurchasing] = useState<CreditPackId | null>(null);
  const [checkoutMessage, setCheckoutMessage] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");

  const handleRenameExam = async (id: string, newTitle: string) => {
    if (!newTitle.trim()) return;
    await renameExam(id, newTitle.trim(), user?.uid);
    if (exam && currentExamId === id) {
      setExam((prev) => prev ? { ...prev, title: newTitle.trim() } : null);
    }
    const history = await getSavedExams(user?.uid);
    setSavedExams(history);
    setRenamingId(null);
  };

  // Load auth state on mount
  useEffect(() => {
    if (isLocalDevelopment || !isFirebaseConfigured || !auth) return;
    
    let unsubProfile: (() => void) | null = null;
    
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (u) {
        setProfileStatus("loading");
        // Run migration from localStorage on first sign in
        try {
          await migrateLocalExams(u.uid);
        } catch (err) {
          console.error("Failed to migrate local history:", err);
        }

        // Listen to Firestore profile updates
        if (db) {
          unsubProfile = onSnapshot(
            doc(db, "users", u.uid),
            (docSnap) => {
              if (docSnap.exists()) {
                const data = docSnap.data();
                setUserProfile({
                  role: data.role || "free",
                  generationsCount: data.generationsCount || 0,
                  freeGenerationsUsed: data.freeGenerationsUsed,
                  generationCredits: data.generationCredits || 0,
                  successfulGenerations: data.successfulGenerations,
                });
              } else {
                setUserProfile({ role: "free", generationsCount: 0, generationCredits: 0 });
              }
              setProfileStatus("ready");
            },
            (profileError) => {
              // Snapshot listener errors are otherwise reported as uncaught by
              // Firestore. Keep the app usable and avoid passing the full SDK
              // error object to browser tooling that may try to serialize it.
              console.error(`Failed to load user profile: ${profileError.message}`);
              setProfileStatus("error");
            },
          );
        }
      } else {
        setUserProfile(null);
        setProfileStatus("loading");
      }
      setUser(u ? {
        uid: u.uid,
        displayName: u.displayName,
        email: u.email,
        photoURL: u.photoURL,
      } : null);
      setAuthLoading(false);
    });

    return () => {
      unsubscribe();
      if (unsubProfile) unsubProfile();
    };
  }, [profileRetryKey]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout_status") !== "success") return;
    // Read the URL after hydration so the server and client render the same initial UI.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCheckoutMessage("Payment received. Your credits will appear here as soon as Stripe confirms the purchase.");
    params.delete("checkout_status");
    params.delete("pack");
    const query = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, []);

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
    if (isLocalDevelopment) {
      setUser({
        uid: "local-dev-user",
        displayName: "Local Developer",
        email: "local@jeff.ai",
        photoURL: null,
      });
      setUserProfile({
        role: isBillingEnabled ? "member" : "pro",
        generationsCount: 0,
        freeGenerationsUsed: 0,
        generationCredits: 0,
      });
      return;
    }
    if (!auth) return;
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error(`Login failed: ${err instanceof Error ? err.message : String(err)}`);
      setError("Failed to sign in. Please try again.");
    }
  };

  const handleLogout = async () => {
    if (isLocalDevelopment) {
      setUser(null);
      setUserProfile(null);
      setExam(null);
      setAnalysis(null);
      setState("ready");
      return;
    }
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

  const handlePurchase = async (pack: CreditPackId) => {
    setError(null);
    setPurchasing(pack);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers,
        body: JSON.stringify({ pack }),
      });
      const data = await readApiJson<{ error?: string; url?: string }>(res);
      if (!res.ok) throw new Error(data.error || "Failed to initiate checkout");
      if (data.url) {
        window.location.assign(data.url);
      } else {
        throw new Error("Checkout did not return a payment URL");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPurchasing(null);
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
      const data = await readApiJson<{ error?: string; url?: string }>(res);
      if (!res.ok) throw new Error(data.error || "Failed to launch billing portal");
      if (data.url) {
        window.location.assign(data.url);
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
    const blobUrls = blobUrlsRef.current;
    return () => {
      blobUrls.forEach((url) => URL.revokeObjectURL(url));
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
    const accepted: File[] = [];
    let totalBytes = files.reduce((sum, item) => sum + item.file.size, 0);
    let rejection: string | null = null;

    for (const file of Array.from(newFiles)) {
      if (!(ACCEPTED_FILE_TYPES as readonly string[]).includes(file.type)) {
        rejection = "Only PDF, PNG, JPEG, and WebP files are supported.";
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        rejection = `${file.name} exceeds the ${formatMegabytes(MAX_FILE_BYTES)} file limit.`;
        continue;
      }
      if (files.length + accepted.length >= MAX_UPLOAD_FILES) {
        rejection = `You can upload at most ${MAX_UPLOAD_FILES} files at once.`;
        break;
      }
      if (totalBytes + file.size > MAX_TOTAL_FILE_BYTES) {
        rejection = `Combined uploads cannot exceed ${formatMegabytes(MAX_TOTAL_FILE_BYTES)}.`;
        continue;
      }
      const isDuplicate = [...files.map((item) => item.file), ...accepted].some(
        (existing) => existing.name === file.name && existing.size === file.size && existing.lastModified === file.lastModified
      );
      if (isDuplicate) continue;
      accepted.push(file);
      totalBytes += file.size;
    }

    const processed = accepted.map((file) => {
      const id = `${file.name}-${Date.now()}-${Math.random()}`;
      let preview: string | undefined;
      if (file.type.startsWith("image/")) {
        preview = URL.createObjectURL(file);
        blobUrlsRef.current.add(preview);
      }
      return { id, file, preview, role: "auto" as const };
    });
    setFiles((previous) => [...previous, ...processed]);
    if (rejection) setError(rejection);
  }, [files]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files.length > 0) processFiles(e.dataTransfer.files);
  }, [processFiles]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) processFiles(e.target.files);
    e.target.value = "";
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

  const updateFileRole = (id: string, role: UploadedFile["role"]) => {
    setFiles((current) => current.map((file) => file.id === id ? { ...file, role } : file));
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
              resolve({ base64, mimeType: uf.file.type, name: uf.file.name, role: uf.role });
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

  const completeGeneratedExam = async (
    generatedExam: GeneratedExam,
    generation: { blueprint?: import("@/lib/jeff/types").ExamBlueprint; trace?: import("@/lib/jeff/types").GenerationTrace }
  ) => {
    pendingGenerationRef.current = { exam: generatedExam, ...generation };
    setExam(generatedExam);
    setCurrentExamId(null);
    setState("exam");
    setSaveStatus("saving");
    try {
      const result = await saveExamWithStatus(generatedExam, user?.uid, generation);
      setCurrentExamId(result.id);
      setSaveStatus(result.savedTo === "cloud" ? "saved" : "device");
      const history = await getSavedExams(user?.uid);
      setSavedExams(history);
    } catch (saveError) {
      console.error("Failed to save generated exam:", saveError);
      setSaveStatus("error");
    }
  };

  const retrySaveExam = () => {
    const pending = pendingGenerationRef.current;
    if (pending) void completeGeneratedExam(pending.exam, pending);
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
        body: JSON.stringify({ files: prep.converted, fastMode, guidance }),
        signal: prep.signal,
      });
      const data = await readApiJson<{
        error?: string;
        analysis: AnalysisResult;
      }>(response);
      if (!response.ok) throw new Error(data.error || "Analysis failed");

      finishApiCall(() => {
        setAnalysis(data.analysis);
        if (guidance.exactQuestionCount !== undefined) {
          setNumQuestions(clampQuestionCount(guidance.exactQuestionCount));
        } else if (data.analysis.detectedQuestionCount) {
          setNumQuestions(clampQuestionCount(data.analysis.detectedQuestionCount));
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
        body: JSON.stringify({
          files: prep.converted,
          skipAnalysis: true,
          fastMode,
          guidance,
          options: { numQuestions: guidance.exactQuestionCount ?? numQuestions, harderThanExpected },
        }),
        signal: prep.signal,
      });
      const data = await readApiJson<{
        error?: string;
        exam: GeneratedExam;
        analysis?: AnalysisResult;
        validation?: { insufficientQuestions?: boolean };
        blueprint?: import("@/lib/jeff/types").ExamBlueprint;
        trace?: import("@/lib/jeff/types").GenerationTrace;
      }>(response);
      if (!response.ok) throw new Error(data.error || "Generation failed");

      finishApiCall(() => {
        if (data.analysis) setAnalysis(data.analysis);
        if (data.validation?.insufficientQuestions) {
          setInsufficientQuestions(true);
        }
        void completeGeneratedExam(data.exam, { blueprint: data.blueprint, trace: data.trace });
      });
    } catch (err) {
      handleApiError(err, "ready");
    }
  };

  const handleGenerate = async (analysisOverride?: AnalysisResult) => {
    const generationAnalysis = analysisOverride ?? analysis;
    if (!generationAnalysis || fileData.length === 0) return;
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
        body: JSON.stringify({
          files: fileData,
          analysis: generationAnalysis,
          fastMode,
          guidance,
          options: { numQuestions: guidance.exactQuestionCount ?? numQuestions, harderThanExpected },
        }),
        signal: controller.signal,
      });
      const data = await readApiJson<{
        error?: string;
        exam: GeneratedExam;
        validation?: { insufficientQuestions?: boolean };
        blueprint?: import("@/lib/jeff/types").ExamBlueprint;
        trace?: import("@/lib/jeff/types").GenerationTrace;
      }>(response);
      if (!response.ok) throw new Error(data.error || "Generation failed");

      finishApiCall(() => {
        if (data.validation?.insufficientQuestions) {
          setInsufficientQuestions(true);
        }
        void completeGeneratedExam(data.exam, { blueprint: data.blueprint, trace: data.trace });
      });
    } catch (err) {
      handleApiError(err, "analysis");
    }
  };

  const handlePracticeWeakAreas = () => {
    if (!analysis?.blueprint || !exam || fileData.length === 0) return;
    const weakTopics = exam.questions.flatMap((question) => {
      const answer = userAnswers.find((entry) => entry.questionNum === question.number);
      return answer?.isCorrect === true && !answer.isPartial ? [] : question.relatedTopics;
    });
    const uniqueTopics = [...new Set(weakTopics)];
    if (uniqueTopics.length === 0) return;
    const nextAnalysis: AnalysisResult = {
      ...analysis,
      blueprint: {
        ...analysis.blueprint,
        confidence: "high",
        uncertainties: ["This follow-up blueprint prioritizes topics missed in your latest attempt."],
        slots: analysis.blueprint.slots.map((slot, index) => ({
          ...slot,
          topics: [uniqueTopics[index % uniqueTopics.length]],
          difficulty: "transfer",
          multiStep: true,
          stylePattern: `${slot.stylePattern}. Target the student's weak area with a new scenario.`,
        })),
      },
    };
    setAnalysis(nextAnalysis);
    void handleGenerate(nextAnalysis);
  };

  const handleReset = () => {
    const resetMessage = state === "exam" && (saveStatus === "saving" || saveStatus === "error")
      ? "Start over? This exam has not been saved yet."
      : state === "taking" && !showResults && userAnswers.some((answer) => answer.answer.trim())
      ? "Start over? Answers in this practice attempt will be cleared."
      : state === "generating" || state === "analyzing"
        ? "Stop this request and start over? Your uploaded files and exam setup will be cleared."
        : state === "analysis" || (state === "ready" && files.length > 0)
          ? "Start over? Your uploaded files and exam setup will be cleared."
          : null;
    if (resetMessage && !window.confirm(resetMessage)) {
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
    setGuidance({});
    setUserAnswers([]);
    setShowResults(false);
    setCurrentExamId(null);
    setCurrentAttemptId(null);
    setSaveStatus(null);
    pendingGenerationRef.current = null;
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
      setSaveStatus("saved");
      pendingGenerationRef.current = null;
      setUserAnswers([]);
      setShowResults(false);
      setState("exam");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteExam = async (id: string) => {
    if (!window.confirm("Delete this saved exam? This cannot be undone.")) return;
    await deleteExam(id, user?.uid);
    const history = await getSavedExams(user?.uid);
    setSavedExams(history);
  };

  // --- Exam-taking ---

  const startTakingExam = () => {
    if (!exam) return;
    setUserAnswers(exam.questions.map((q) => ({ questionNum: q.number, answer: "" })));
    setShowResults(false);
    setCurrentAttemptId(null);
    setTimeLeft(parseTimeLimit(exam.timeLimit));
    setCurrentAttemptId(crypto.randomUUID());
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
        const correctLetter = q.correctAnswer?.trim().toUpperCase() ||
          q.solution.match(/^([A-D])/i)?.[1]?.toUpperCase();
        return { ...ua, isCorrect: correctLetter === ua.answer.toUpperCase() };
      });

      if (currentExamId) {
        const correct = graded.filter((a) => a.isCorrect === true).length;
        const gradeTotal = graded.filter((a) => a.isCorrect !== undefined).length;
        updateExamScore(currentExamId, correct, 0, gradeTotal, user?.uid).then(() => {
          getSavedExams(user?.uid).then((history) => setSavedExams(history));
        });
        if (currentAttemptId) void upsertPracticeAttempt(currentExamId, currentAttemptId, exam, graded, user?.uid);
      }
      return graded;
    });
    setShowResults(true);
  }, [exam, currentExamId, currentAttemptId, user]);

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
        if (currentAttemptId && exam) void upsertPracticeAttempt(currentExamId, currentAttemptId, exam, updated, user?.uid);
      }
      return updated;
    });
  };

  // --- Render ---

  const billing = billingSnapshot({ ...(userProfile || {}), email: user?.email });
  const hasUnlimitedGeneration = billing.unlimitedAdmin || billing.legacyPro;
  const canGenerate = profileStatus !== "ready" || hasUnlimitedGeneration || (billing.remainingGenerations ?? 0) > 0;

  if (!isFirebaseConfigured && !isLocalDevelopment) {
    return (
      <div className={`${styles.app} ${styles.initScreen}`}>
        <span className={styles.initText}>JEFF is not configured. Contact the site administrator.</span>
      </div>
    );
  }

  if (isFirebaseConfigured && authLoading) {
    return (
      <div className={`${styles.app} ${styles.initScreen}`}>
        <span className={styles.initText}>Loading...</span>
      </div>
    );
  }

  if (isFirebaseConfigured && !user) {
    return (
      <div className={`${styles.app} ${styles.loginPage}`}>
        <div className={styles.loginCard}>
          <Image src="/logo_indigo_sq.png" alt="JEFF" width={64} height={64} />
          <div className={styles.loginBrand}>
            <h1 className={styles.loginTitle}>JEFF</h1>
            <p className={styles.loginSubtitle}>
              Upload your course materials. Get a practice exam that matches your professor&apos;s style.
            </p>
          </div>
          
          <div className={styles.loginFeatures}>
            <div className={styles.loginFeatureRow}>
              <svg className={styles.loginFeatureIcon} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              <span>Analyzes past exams, syllabi, and notes to identify topic distributions and question patterns</span>
            </div>
            <div className={styles.loginFeatureRow}>
              <svg className={styles.loginFeatureIcon} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
              <span>Generates practice exams with auto-graded MCQs, free-response, and step-by-step solutions</span>
            </div>
            <div className={styles.loginFeatureRow}>
              <svg className={styles.loginFeatureIcon} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
              <span>Share practice tests with classmates via a link</span>
            </div>
          </div>

          <button onClick={handleLogin} className={styles.loginBtn}>
            <svg width="18" height="18" viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Sign in with Google
          </button>
          <p className={styles.loginLegal}>
            By continuing, you agree to the <Link href="/terms">Terms of Service</Link> and acknowledge the <Link href="/privacy">Privacy Policy</Link>.
          </p>
          {isBillingEnabled ? (
            <p className={styles.loginPricing}>Your first two complete exams are free.</p>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <button className={styles.brand} onClick={handleReset}>
          <Image src="/logo_indigo_sq.png" alt="JEFF" width={28} height={28} />
          <span>JEFF</span>
        </button>
        <div className={styles.headerRight}>
          {state !== "ready" && (
            <button onClick={handleReset} className={styles.newBtn}>New</button>
          )}
          {user && (
            <div className={styles.headerUserInfo}>
              {user.photoURL && (
                <Image
                  src={user.photoURL}
                  alt={user.displayName || "User"}
                  width={24}
                  height={24}
                  className={styles.userAvatar}
                />
              )}
              <span className={styles.userName}>
                {user.displayName || user.email}
                {profileStatus === "ready" && userProfile?.role === "pro" && (
                  <span className={styles.proBadge}>PRO</span>
                )}
              </span>
              {isBillingEnabled && (profileStatus === "error" ? (
                <button
                  onClick={() => setProfileRetryKey((key) => key + 1)}
                  className={`${styles.newBtn} ${styles.headerBtnSmall}`}
                  title="Account details are temporarily unavailable. Retry loading them."
                >
                  Retry account details
                </button>
              ) : profileStatus === "loading" ? (
                <span className={styles.accountStatus}>Checking account…</span>
              ) : userProfile?.role === "pro" ? (
                  <button onClick={handleManageBilling} className={`${styles.newBtn} ${styles.headerBtnSmall}`}>
                    Billing
                  </button>
                ) : (
                  <button onClick={() => setShowPricing(true)} className={`${styles.upgradeBtn} ${styles.headerBtnSmall}`}>
                    {billing.remainingGenerations} left
                  </button>
                )
              )}
              <button onClick={handleLogout} className={`${styles.newBtn} ${styles.headerBtnSmall}`}>
                Sign out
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

      {checkoutMessage && (
        <div className={styles.checkoutBar}>
          <span>{checkoutMessage}</span>
          <button onClick={() => setCheckoutMessage(null)}>Dismiss</button>
        </div>
      )}

      <div className={styles.dashboardContainer}>
        {/* Sidebar History */}
        {user && savedExams.length > 0 && (
          <aside className={styles.sidebar}>
            <div className={styles.sidebarHeader}>
              <span className={styles.sidebarLabel}>History</span>
              <button 
                onClick={handleReset} 
                className={`${styles.newBtn} ${styles.headerBtnSmall}`}
                title="Create new exam"
              >
                + New
              </button>
            </div>
            <div className={styles.sidebarList}>
              {savedExams.map((s) => (
                <div 
                  key={s.id} 
                  className={`${styles.sidebarItem} ${currentExamId === s.id ? styles.sidebarItemActive : ""}`}
                >
                  {renamingId === s.id ? (
                    <div className={styles.sidebarRenameRow}>
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRenameExam(s.id, renameValue);
                          if (e.key === "Escape") setRenamingId(null);
                        }}
                        className={styles.sidebarRenameInput}
                        autoFocus
                      />
                      <button
                        onClick={() => handleRenameExam(s.id, renameValue)}
                        className={styles.sidebarRenameConfirm}
                        title="Save"
                      >
                        ✓
                      </button>
                      <button
                        onClick={() => setRenamingId(null)}
                        className={styles.sidebarRenameCancel}
                        title="Cancel"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        className={styles.sidebarItemContent}
                        onClick={() => handleLoadExam(s.id)}
                      >
                        <span className={`${styles.sidebarItemTitle} ${currentExamId === s.id ? styles.sidebarItemTitleActive : ""}`}>
                          {s.title}
                        </span>
                        <span className={styles.sidebarItemMeta}>
                          {s.questionCount} {s.questionCount === 1 ? "question" : "questions"}{s.lastScore ? ` · ${s.lastScore.correct}/${s.lastScore.total}` : ""}
                        </span>
                      </button>
                      <div className={styles.sidebarActions}>
                        <button
                          onClick={() => {
                            setRenamingId(s.id);
                            setRenameValue(s.title);
                          }}
                          className={styles.sidebarActionBtn}
                          title="Rename"
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDeleteExam(s.id)}
                          className={styles.sidebarActionBtn}
                          title="Delete"
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </aside>
        )}

        <main className={styles.main}>
          {state === "ready" && (
            !canGenerate ? (
              isBillingEnabled ? (
                <PricingPanel
                  compact
                  remainingGenerations={billing.remainingGenerations}
                  purchasing={purchasing}
                  onPurchase={handlePurchase}
                />
              ) : (
                <section className={styles.limitReached} aria-labelledby="limit-reached-title">
                  <h2 id="limit-reached-title">Free generation limit reached</h2>
                  <p>This account has used its two successful exam generations.</p>
                </section>
              )
            ) : (
              <>
                <FileUpload
                  files={files}
                  isDragActive={isDragActive}
                  fastMode={fastMode}
                  harderThanExpected={harderThanExpected}
                  guidance={guidance}
                  onDrop={handleDrop}
                  onDragOver={(e) => { e.preventDefault(); setIsDragActive(true); }}
                  onDragLeave={() => setIsDragActive(false)}
                  onFileInput={handleFileInput}
                  onRemoveFile={removeFile}
                  onFileRoleChange={updateFileRole}
                  onAnalyze={handleAnalyze}
                  onQuickGenerate={handleQuickGenerate}
                  onFastModeChange={setFastMode}
                  onHarderThanExpectedChange={setHarderThanExpected}
                  onGuidanceChange={(nextGuidance) => {
                    setGuidance(nextGuidance);
                    if (nextGuidance.exactQuestionCount !== undefined) {
                      setNumQuestions(clampQuestionCount(nextGuidance.exactQuestionCount));
                    }
                  }}
                />
              </>
            )
          )}

          {(state === "analyzing" || state === "generating") && (
            <ProgressBar
              key={state}
              phase={state}
              completed={apiComplete}
              onCancel={handleCancel}
            />
          )}

          {state === "analysis" && analysis && (
            <AnalysisView
              analysis={analysis}
              numQuestions={numQuestions}
              harderThanExpected={harderThanExpected}
              onHarderThanExpectedChange={setHarderThanExpected}
              onNumQuestionsChange={(count) => {
                setNumQuestions(count);
                if (guidance.exactQuestionCount !== undefined) {
                  setGuidance((current) => ({ ...current, exactQuestionCount: count }));
                }
              }}
              onAnalysisChange={setAnalysis}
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
              saveStatus={saveStatus}
              onRetrySave={retrySaveExam}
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
              onPracticeWeakAreas={analysis?.blueprint && fileData.length > 0 ? handlePracticeWeakAreas : undefined}
              onBack={() => setState("exam")}
              examId={currentExamId}
            />
          )}
        </main>
      </div>

      {showPricing && isBillingEnabled ? (
        <div className={styles.pricingOverlay} role="dialog" aria-modal="true" aria-label="JEFF pricing">
          <PricingPanel
            remainingGenerations={billing.remainingGenerations}
            purchasing={purchasing}
            onPurchase={handlePurchase}
            onClose={() => setShowPricing(false)}
          />
        </div>
      ) : null}

    </div>
  );
}
