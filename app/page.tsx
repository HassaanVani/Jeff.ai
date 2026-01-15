"use client";

import { useState, useCallback } from "react";
import Image from "next/image";
import styles from "./page.module.css";
import { AnalysisResult, GeneratedExam } from "@/lib/gemini/client";

type AppState = "ready" | "analyzing" | "analysis" | "generating" | "exam";

interface FileData {
  base64: string;
  mimeType: string;
  name: string;
}

interface UploadedFile {
  id: string;
  file: File;
  preview?: string;
}

const ACCEPTED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

export default function Home() {
  const [state, setState] = useState<AppState>("ready");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [fileData, setFileData] = useState<FileData[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [exam, setExam] = useState<GeneratedExam | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [showTip, setShowTip] = useState(true);
  const [numQuestions, setNumQuestions] = useState(10);

  const processFiles = useCallback(async (newFiles: FileList | File[]) => {
    const fileArray = Array.from(newFiles).filter(
      (f) => ACCEPTED_TYPES.includes(f.type) && f.size < 20 * 1024 * 1024
    );

    const processed = await Promise.all(
      fileArray.map(async (file) => {
        const id = `${file.name}-${Date.now()}`;
        let preview: string | undefined;
        if (file.type.startsWith("image/")) {
          preview = URL.createObjectURL(file);
        }
        return { id, file, preview };
      })
    );

    setFiles((prev) => [...prev, ...processed].slice(0, 30));
    setShowTip(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragActive(false);
      if (e.dataTransfer.files.length > 0) processFiles(e.dataTransfer.files);
    },
    [processFiles]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files) processFiles(e.target.files);
    },
    [processFiles]
  );

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const convertFilesToBase64 = async (uploadedFiles: UploadedFile[]): Promise<FileData[]> => {
    return Promise.all(
      uploadedFiles.map(async (uf) => {
        const arrayBuffer = await uf.file.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString("base64");
        return { base64, mimeType: uf.file.type, name: uf.file.name };
      })
    );
  };

  const handleAnalyze = async () => {
    if (files.length === 0) return;
    setState("analyzing");
    setError(null);

    try {
      const converted = await convertFilesToBase64(files);
      setFileData(converted);

      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: converted }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Analysis failed");

      setAnalysis(data.analysis);
      setState("analysis");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
      setState("ready");
    }
  };

  const handleGenerate = async () => {
    if (!analysis || fileData.length === 0) return;
    setState("generating");
    setError(null);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: fileData, analysis, options: { numQuestions } }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed");

      setExam(data.exam);
      setState("exam");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
      setState("analysis");
    }
  };

  const handleReset = () => {
    setState("ready");
    setFiles([]);
    setFileData([]);
    setAnalysis(null);
    setExam(null);
    setError(null);
    setShowTip(true);
  };

  return (
    <div className={styles.app}>
      {/* Compact Header */}
      <header className={styles.header}>
        <div className={styles.brand} onClick={handleReset}>
          <Image
            src="/JEFF_transparent-removebg-preview.png"
            alt="JEFF"
            width={32}
            height={32}
            className={styles.logo}
          />
          <span className={styles.brandName}>JEFF</span>
        </div>
        {state !== "ready" && (
          <button onClick={handleReset} className={styles.resetBtn}>
            New Session
          </button>
        )}
      </header>

      {/* Error */}
      {error && (
        <div className={styles.error}>
          <span>⚠️ {error}</span>
          <button onClick={() => setError(null)}>×</button>
        </div>
      )}

      {/* Main workspace */}
      <main className={styles.workspace}>
        {/* Upload / Ready state */}
        {state === "ready" && (
          <div className={styles.uploadArea}>
            {showTip && files.length === 0 && (
              <div className={styles.welcomeTip}>
                <h2>Drop your study materials</h2>
                <p>
                  Past exams, lecture notes, textbook pages — JEFF analyzes everything
                  to predict what&apos;s on your next test.
                </p>
              </div>
            )}

            <div
              className={`${styles.dropzone} ${isDragActive ? styles.active : ""} ${files.length > 0 ? styles.compact : ""
                }`}
              onDrop={handleDrop}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragActive(true);
              }}
              onDragLeave={() => setIsDragActive(false)}
            >
              <input
                type="file"
                id="file-input"
                className={styles.fileInput}
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileInput}
              />
              <label htmlFor="file-input" className={styles.dropLabel}>
                {files.length === 0 ? (
                  <>
                    <span className={styles.dropIcon}>+</span>
                    <span className={styles.dropText}>
                      Drop files or <u>browse</u>
                    </span>
                    <span className={styles.dropHint}>PDFs & images, up to 30 files</span>
                  </>
                ) : (
                  <span className={styles.dropText}>+ Add more</span>
                )}
              </label>
            </div>

            {files.length > 0 && (
              <>
                <div className={styles.fileGrid}>
                  {files.map((f) => (
                    <div key={f.id} className={styles.fileCard}>
                      {f.preview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={f.preview} alt="" className={styles.fileThumb} />
                      ) : (
                        <div className={styles.filePdf}>PDF</div>
                      )}
                      <span className={styles.fileName}>{f.file.name}</span>
                      <button
                        onClick={() => removeFile(f.id)}
                        className={styles.fileRemove}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <button onClick={handleAnalyze} className={styles.analyzeBtn}>
                  Analyze {files.length} file{files.length !== 1 ? "s" : ""}
                  <span className={styles.arrow}>→</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* Analyzing */}
        {state === "analyzing" && (
          <div className={styles.loading}>
            <div className={styles.spinner} />
            <p>Analyzing your materials...</p>
          </div>
        )}

        {/* Analysis results */}
        {state === "analysis" && analysis && (
          <div className={styles.analysisView}>
            <div className={styles.analysisHeader}>
              <h2>Analysis Complete</h2>
              <p>JEFF identified these patterns in your materials:</p>
            </div>

            <div className={styles.insightsGrid}>
              <div className={styles.insightCard}>
                <h3>Topics ({analysis.topics.length})</h3>
                <div className={styles.topicList}>
                  {analysis.topics.slice(0, 5).map((t) => (
                    <div key={t.topic} className={styles.topicRow}>
                      <span>{t.topic}</span>
                      <span className={styles.topicPct}>{t.percentage}%</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={styles.insightCard}>
                <h3>Style Detected</h3>
                <ul className={styles.styleList}>
                  <li>
                    {analysis.stylePatterns.isWordyQuestions
                      ? "Wordy questions"
                      : "Concise questions"}
                  </li>
                  <li>
                    {analysis.stylePatterns.isCalculusHeavy
                      ? "Calculus-heavy"
                      : "Algebra-focused"}
                  </li>
                  {analysis.stylePatterns.significantFigures && (
                    <li>{analysis.stylePatterns.significantFigures} sig figs required</li>
                  )}
                  <li>Difficulty: {analysis.difficultyLevel}</li>
                </ul>
              </div>

              {analysis.stylePatterns.commonTraps.length > 0 && (
                <div className={styles.insightCard}>
                  <h3>Watch Out For</h3>
                  <ul className={styles.trapList}>
                    {analysis.stylePatterns.commonTraps.slice(0, 4).map((trap) => (
                      <li key={trap}>{trap}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className={styles.generateSection}>
              <div className={styles.questionCount}>
                <label>Questions:</label>
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={numQuestions}
                  onChange={(e) => setNumQuestions(parseInt(e.target.value) || 10)}
                />
              </div>
              <button onClick={handleGenerate} className={styles.generateBtn}>
                Generate Practice Exam
              </button>
            </div>
          </div>
        )}

        {/* Generating */}
        {state === "generating" && (
          <div className={styles.loading}>
            <div className={styles.spinner} />
            <p>Generating {numQuestions} questions...</p>
          </div>
        )}

        {/* Exam view */}
        {state === "exam" && exam && (
          <div className={styles.examView}>
            <div className={styles.examToolbar}>
              <h2>{exam.title}</h2>
              <div className={styles.examMeta}>
                {exam.totalPoints} pts • {exam.timeLimit}
              </div>
            </div>

            <div className={styles.questionsScroll}>
              {exam.questions.map((q) => (
                <div key={q.number} className={styles.questionCard}>
                  <div className={styles.questionTop}>
                    <span className={styles.qNum}>Q{q.number}</span>
                    <span className={styles.qPts}>{q.points} pts</span>
                  </div>
                  <div className={styles.qText}>{q.question}</div>

                  {q.options && (
                    <div className={styles.qOptions}>
                      {q.options.map((opt, i) => (
                        <div key={i} className={styles.qOption}>
                          {opt}
                        </div>
                      ))}
                    </div>
                  )}

                  <details className={styles.solutionToggle}>
                    <summary>Show Solution</summary>
                    <div className={styles.solutionContent}>
                      <div className={styles.solutionText}>{q.solution}</div>
                      <div className={styles.rationale}>
                        <strong>Why this question?</strong>
                        <p>{q.rationalization}</p>
                      </div>
                    </div>
                  </details>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
