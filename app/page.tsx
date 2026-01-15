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
  const [numQuestions, setNumQuestions] = useState(10);

  const processFiles = useCallback(async (newFiles: FileList | File[]) => {
    const fileArray = Array.from(newFiles).filter(
      (f) => ACCEPTED_TYPES.includes(f.type) && f.size < 20 * 1024 * 1024
    );

    const processed = await Promise.all(
      fileArray.map(async (file) => {
        const id = `${file.name}-${Date.now()}-${Math.random()}`;
        let preview: string | undefined;
        if (file.type.startsWith("image/")) {
          preview = URL.createObjectURL(file);
        }
        return { id, file, preview };
      })
    );

    setFiles((prev) => [...prev, ...processed].slice(0, 30));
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
  };

  return (
    <div className={styles.container}>
      {/* Sidebar */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarTop}>
          <div className={styles.brand}>
            <Image
              src="/JEFF_transparent-removebg-preview.png"
              alt="JEFF"
              width={40}
              height={40}
            />
          </div>
          <nav className={styles.nav}>
            <button
              className={`${styles.navItem} ${state === "ready" ? styles.active : ""}`}
              onClick={handleReset}
            >
              <span className={styles.navIcon}>📁</span>
              <span>Upload</span>
            </button>
            {analysis && (
              <button
                className={`${styles.navItem} ${state === "analysis" ? styles.active : ""}`}
                onClick={() => setState("analysis")}
              >
                <span className={styles.navIcon}>📊</span>
                <span>Analysis</span>
              </button>
            )}
            {exam && (
              <button
                className={`${styles.navItem} ${state === "exam" ? styles.active : ""}`}
                onClick={() => setState("exam")}
              >
                <span className={styles.navIcon}>📝</span>
                <span>Exam</span>
              </button>
            )}
          </nav>
        </div>
        <div className={styles.sidebarBottom}>
          <div className={styles.fileCounter}>
            {files.length > 0 && `${files.length} files`}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className={styles.main}>
        {/* Error Toast */}
        {error && (
          <div className={styles.toast}>
            <span>{error}</span>
            <button onClick={() => setError(null)}>×</button>
          </div>
        )}

        {/* Upload State */}
        {state === "ready" && (
          <div className={styles.uploadView}>
            <div
              className={`${styles.dropzone} ${isDragActive ? styles.active : ""}`}
              onDrop={handleDrop}
              onDragOver={(e) => { e.preventDefault(); setIsDragActive(true); }}
              onDragLeave={() => setIsDragActive(false)}
            >
              <input
                type="file"
                id="file-input"
                className={styles.hiddenInput}
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileInput}
              />
              <label htmlFor="file-input" className={styles.dropContent}>
                <div className={styles.dropIcon}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                </div>
                <div className={styles.dropText}>
                  <strong>Drop files here</strong>
                  <span>or click to browse</span>
                </div>
              </label>
            </div>

            {files.length > 0 && (
              <>
                <div className={styles.fileList}>
                  {files.map((f) => (
                    <div key={f.id} className={styles.fileItem}>
                      {f.preview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={f.preview} alt="" className={styles.fileThumb} />
                      ) : (
                        <div className={styles.filePdf}>PDF</div>
                      )}
                      <span className={styles.fileName}>
                        {f.file.name.length > 20
                          ? f.file.name.slice(0, 17) + "..."
                          : f.file.name}
                      </span>
                      <button onClick={() => removeFile(f.id)} className={styles.fileRemove}>
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <button onClick={handleAnalyze} className={styles.primaryBtn}>
                  Analyze Materials
                </button>
              </>
            )}
          </div>
        )}

        {/* Loading States */}
        {(state === "analyzing" || state === "generating") && (
          <div className={styles.loadingView}>
            <div className={styles.loader} />
            <p>{state === "analyzing" ? "Analyzing your materials..." : `Generating ${numQuestions} questions...`}</p>
          </div>
        )}

        {/* Analysis State */}
        {state === "analysis" && analysis && (
          <div className={styles.analysisView}>
            <div className={styles.analysisGrid}>
              <div className={styles.card}>
                <h3>Topics</h3>
                <div className={styles.topicBars}>
                  {analysis.topics.slice(0, 6).map((t) => (
                    <div key={t.topic} className={styles.topicBar}>
                      <div className={styles.topicInfo}>
                        <span>{t.topic}</span>
                        <span>{t.percentage}%</span>
                      </div>
                      <div className={styles.barTrack}>
                        <div className={styles.barFill} style={{ width: `${t.percentage}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className={styles.card}>
                <h3>Question Style</h3>
                <ul className={styles.styleList}>
                  <li>{analysis.stylePatterns.isWordyQuestions ? "Wordy" : "Concise"} questions</li>
                  <li>{analysis.stylePatterns.isCalculusHeavy ? "Calculus-heavy" : "Algebra-focused"}</li>
                  {analysis.stylePatterns.significantFigures && (
                    <li>{analysis.stylePatterns.significantFigures} sig figs</li>
                  )}
                  <li>Difficulty: {analysis.difficultyLevel}</li>
                </ul>
              </div>

              {analysis.stylePatterns.commonTraps.length > 0 && (
                <div className={styles.card}>
                  <h3>Common Traps</h3>
                  <ul className={styles.trapList}>
                    {analysis.stylePatterns.commonTraps.slice(0, 4).map((trap) => (
                      <li key={trap}>{trap}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className={styles.generateBar}>
              <label>
                Questions:
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={numQuestions}
                  onChange={(e) => setNumQuestions(parseInt(e.target.value) || 10)}
                />
              </label>
              <button onClick={handleGenerate} className={styles.primaryBtn}>
                Generate Exam
              </button>
            </div>
          </div>
        )}

        {/* Exam State */}
        {state === "exam" && exam && (
          <div className={styles.examView}>
            <header className={styles.examHeader}>
              <h1>{exam.title}</h1>
              <span>{exam.totalPoints} pts • {exam.timeLimit}</span>
            </header>

            <div className={styles.questionList}>
              {exam.questions.map((q) => (
                <div key={q.number} className={styles.questionItem}>
                  <div className={styles.qHeader}>
                    <span className={styles.qNum}>Q{q.number}</span>
                    <span className={styles.qPts}>{q.points} pts</span>
                  </div>
                  <p className={styles.qText}>{q.question}</p>

                  {q.options && (
                    <div className={styles.qOptions}>
                      {q.options.map((opt, i) => (
                        <div key={i} className={styles.qOption}>{opt}</div>
                      ))}
                    </div>
                  )}

                  <details className={styles.solution}>
                    <summary>Solution</summary>
                    <div className={styles.solutionBody}>
                      <p>{q.solution}</p>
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
