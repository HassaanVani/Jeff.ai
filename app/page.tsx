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
  const [debugLogs, setDebugLogs] = useState<string[]>([]);

  // Capture console errors for headless browser diagnostics
  useEffect(() => {
    const handleLog = (msg: string) => {
      setDebugLogs((prev) => [...prev, msg]);
    };
    const originalError = console.error;
    console.error = (...args: any[]) => {
      handleLog(args.map(String).join(" "));
      originalError.apply(console, args);
    };
    const handleError = (e: ErrorEvent) => {
      handleLog(e.message || String(e));
    };
    window.addEventListener("error", handleError);
    return () => {
      console.error = originalError;
      window.removeEventListener("error", handleError);
    };
  }, []);

  // Load saved exams on mount
  useEffect(() => {
    const existing = localStorage.getItem("jeff-exam-history");
    if (!existing || !existing.includes("exam-physics2-test")) {
      const mockPhysicsExam = {
        title: "Physics II: Electromagnetism & Optics Practice Exam",
        instructions: "Answer all questions. Show your work for free response questions. Formulas are provided in the questions where necessary. Use $k_e = 8.99 \\times 10^9 \\text{ N}\\cdot\\text{m}^2/\\text{C}^2$ and $\\epsilon_0 = 8.85 \\times 10^{-12} \\text{ F/m}$.",
        totalPoints: 100,
        timeLimit: "60 minutes",
        questions: [
          {
            number: 1,
            points: 20,
            type: "multiple-choice",
            question: "Calculate the electric field $E$ at a distance $r$ from a point charge $q$ using Coulomb's Law: $$E = k_e \\frac{|q|}{r^2}$$ What is the electric field at a distance of $r = 0.5\\text{ m}$ from a point charge of $q = 2.0\\text{ }\\mu\\text{C}$?",
            options: [
              "A) $7.19 \\times 10^4 \\text{ N/C}$",
              "B) $3.60 \\times 10^4 \\text{ N/C}$",
              "C) $1.44 \\times 10^5 \\text{ N/C}$",
              "D) $2.88 \\times 10^5 \\text{ N/C}$"
            ],
            solution: "A) $7.19 \\times 10^4 \\text{ N/C}$. \nCalculation: $E = (8.99 \\times 10^9) \\frac{2.0 \\times 10^{-6}}{(0.5)^2} = \\frac{1.798 \\times 10^4}{0.25} = 7.19 \\times 10^4 \\text{ N/C}$.",
            rationalization: "Verifies the application of Coulomb's Law for point charges in electrostatic conditions.",
            relatedTopics: ["Electrostatics", "Coulomb's Law"]
          },
          {
            number: 2,
            points: 25,
            type: "free-response",
            question: "Gauss's Law states that the net electric flux through any closed surface is proportional to the enclosed electric charge: $$\\oint \\vec{E} \\cdot d\\vec{A} = \\frac{q_{\\text{enc}}}{\\epsilon_0}$$ Prove that the electric field outside a uniformly charged solid sphere of radius $R$ and total charge $Q$ is identical to that of a point charge. Show all integration steps.",
            options: [],
            solution: "1. Choose a spherical Gaussian surface of radius $r > R$.\n2. By symmetry, $\\vec{E}$ is constant and radial: $\\oint \\vec{E} \\cdot d\\vec{A} = E (4\\pi r^2)$.\n3. Apply Gauss's Law: $E (4\\pi r^2) = \\frac{Q}{\\epsilon_0} \\implies E = \\frac{Q}{4\\pi \\epsilon_0 r^2} = k_e \\frac{Q}{r^2}$.",
            rationalization: "Tests conceptual derivation skills in electrostatic symmetry using Gauss's Law.",
            relatedTopics: ["Gauss's Law", "Spherical Symmetry"]
          },
          {
            number: 3,
            points: 25,
            type: "calculation",
            question: "An RLC circuit is connected to an AC voltage source with angular frequency $\\omega$. The impedance $Z$ of the circuit is given by: $$Z = \\sqrt{R^2 + \\left(\\omega L - \\frac{1}{\\omega C}\\right)^2}$$ Find the resonant frequency $\\omega_0$ at which the impedance $Z$ is minimized and the current is maximized.",
            options: [],
            solution: "Impedance $Z$ is minimized when the inductive reactance equals the capacitive reactance:\n$$\\omega L - \\frac{1}{\\omega C} = 0 \\implies \\omega^2 = \\frac{1}{LC} \\implies \\omega_0 = \\frac{1}{\\sqrt{LC}}$$",
            rationalization: "Verifies understanding of AC circuit dynamics and the mathematical definition of resonance.",
            relatedTopics: ["RLC Circuits", "Resonance"]
          },
          {
            number: 4,
            points: 30,
            type: "free-response",
            question: "Maxwell's Equations form the foundation of electromagnetism. One of these equations is Faraday's Law of Induction: $$\\oint \\vec{E} \\cdot d\\vec{s} = -\\frac{d\\Phi_B}{dt}$$ Explain the physical meaning of the negative sign (Lenz's Law) and calculate the induced EMF in a loop where the magnetic flux changes according to $\\Phi_B(t) = a t^2 - b t$, where $a = 2.0\\text{ Wb/s}^2$ and $b = 3.0\\text{ Wb/s}$.",
            options: [],
            solution: "The negative sign indicates that the induced current creates a magnetic field that opposes the change in magnetic flux (Lenz's Law).\nEMF is given by: $$\\mathcal{E} = -\\frac{d\\Phi_B}{dt} = -(2at - b)$$\nFor the given values: $\\mathcal{E} = -4.0t + 3.0\\text{ V}$.",
            rationalization: "Tests Faraday's law integration, differentiation, and conceptual understanding of induction.",
            relatedTopics: ["Faraday's Law", "Lenz's Law", "Electromagnetic Induction"]
          }
        ]
      };
      
      const savedExams = [
        {
          id: "exam-physics2-test",
          title: mockPhysicsExam.title,
          date: new Date().toISOString(),
          questionCount: mockPhysicsExam.questions.length,
          totalPoints: mockPhysicsExam.totalPoints,
          timeLimit: mockPhysicsExam.timeLimit,
          exam: mockPhysicsExam
        }
      ];
      localStorage.setItem("jeff-exam-history", JSON.stringify(savedExams));
    }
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
    fallbackState: AppState,
    allowEmptyFiles = false
  ): Promise<{ converted: FileData[]; signal: AbortSignal } | null> => {
    if (files.length === 0 && !allowEmptyFiles) return null;
    preLoadingStateRef.current = fallbackState;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setState(loadingState);
    setError(null);
    const converted = files.length > 0 ? await convertFilesToBase64(files) : [];
    setFileData(converted);
    return { converted, signal: controller.signal };
  };

  const handlePhysics2Generate = async (mode: "spec" | "general") => {
    const prep = await prepareApiCall("generating", "ready", true);
    if (!prep) return;
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: prep.converted,
          skipAnalysis: true,
          fastMode,
          options: {
            customExamType: mode === "spec" ? "physics2-spec" : "physics2-general",
            numQuestions: 8,
            examTitle: mode === "spec" ? "Physics II Final (Speculated)" : "Physics II Final (General Topics)",
            timeLimit: "120 minutes"
          }
        }),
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
            onPhysics2Generate={handlePhysics2Generate}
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
          />
        )}
      </main>
      {debugLogs.length > 0 && (
        <div style={{ padding: "12px 20px", background: "#330000", color: "#ff9999", fontFamily: "monospace", fontSize: "11px", borderTop: "2px solid #ff3333", zIndex: 99999, position: "relative" }}>
          <strong>Captured Browser Errors:</strong>
          <ul style={{ margin: "6px 0 0 16px", padding: 0 }}>
            {debugLogs.map((log, i) => <li key={i}>{log}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
