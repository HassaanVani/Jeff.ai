"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Image from "next/image";
import styles from "./page.module.css";
import { AnalysisResult, GeneratedExam } from "@/lib/gemini/client";
import { saveExam, getSavedExams, loadExam, deleteExam, updateExamScore, SavedExam } from "@/lib/storage";
import { exportPDF } from "@/lib/pdf";
import { AppState, UploadedFile, FileData, UserAnswer } from "./types";
import FileUpload from "./components/FileUpload";
import ProgressBar from "./components/ProgressBar";
import AnalysisView from "./components/AnalysisView";
import ExamPreview from "./components/ExamPreview";
import ExamTaker from "./components/ExamTaker";

const ACCEPTED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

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


  // Load saved exams on mount
  useEffect(() => {
    setSavedExams(getSavedExams());
  }, []);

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
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: prep.converted, skipAnalysis: true, fastMode, options: { numQuestions } }),
        signal: prep.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed");

      finishApiCall(() => {
        setExam(data.exam);
        if (data.analysis) setAnalysis(data.analysis);
        if (data.validation?.insufficientQuestions) {
          setInsufficientQuestions(true);
        }
        const id = saveExam(data.exam);
        setCurrentExamId(id);
        setSavedExams(getSavedExams());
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
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: fileData, analysis, fastMode, options: { numQuestions } }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed");

      finishApiCall(() => {
        setExam(data.exam);
        if (data.validation?.insufficientQuestions) {
          setInsufficientQuestions(true);
        }
        const id = saveExam(data.exam);
        setCurrentExamId(id);
        setSavedExams(getSavedExams());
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
    setSavedExams(getSavedExams());
  };

  const handleLoadExam = (id: string) => {
    const loaded = loadExam(id);
    if (!loaded) return;
    setExam(loaded);
    setCurrentExamId(id);
    setUserAnswers([]);
    setShowResults(false);
    setState("exam");
  };

  const handleDeleteExam = (id: string) => {
    deleteExam(id);
    setSavedExams(getSavedExams());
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
        updateExamScore(currentExamId, correct, 0, gradeTotal);
        setSavedExams(getSavedExams());
      }
      return graded;
    });
    setShowResults(true);
  }, [exam, currentExamId]);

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
        updateExamScore(currentExamId, correct, partial, total);
        setSavedExams(getSavedExams());
      }
      return updated;
    });
  };

  // --- Render ---

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <button className={styles.brand} onClick={handleReset}>
          <Image src="/JEFF_transparent-removebg-preview.png" alt="JEFF" width={28} height={28} />
          <span>JEFF</span>
        </button>
        {state !== "ready" && (
          <button onClick={handleReset} className={styles.newBtn}>New</button>
        )}
      </header>

      {error && (
        <div className={styles.errorBar}>
          <span>{error}</span>
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      <main className={styles.main}>
        {state === "ready" && (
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
  );
}
