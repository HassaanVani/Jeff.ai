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
    <div className={styles.app}>
      {/* Header */}
      <header className={styles.header}>
        <button className={styles.brand} onClick={handleReset}>
          <Image
            src="/JEFF_transparent-removebg-preview.png"
            alt="JEFF"
            width={28}
            height={28}
          />
          <span>JEFF</span>
        </button>
        {state !== "ready" && (
          <button onClick={handleReset} className={styles.newBtn}>
            New
          </button>
        )}
      </header>

      {/* Error */}
      {error && (
        <div className={styles.errorBar}>
          <span>{error}</span>
          <button onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      {/* Main */}
      <main className={styles.main}>
        {/* Upload */}
        {state === "ready" && (
          <section className={styles.uploadSection}>
            <h1 className={styles.title}>Drop your study materials</h1>
            <p className={styles.subtitle}>
              Past exams, notes, textbook pages — we analyze everything to predict your next test.
            </p>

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
              <label htmlFor="file-input" className={styles.dropLabel}>
                <svg className={styles.uploadIcon} width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span className={styles.dropPrimary}>Click to upload or drag files</span>
                <span className={styles.dropSecondary}>PDF and images, up to 30 files</span>
              </label>
            </div>

            {files.length > 0 && (
              <>
                <div className={styles.fileChips}>
                  {files.map((f) => (
                    <div key={f.id} className={styles.chip}>
                      {f.preview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={f.preview} alt="" className={styles.chipImg} />
                      ) : (
                        <span className={styles.chipPdf}>PDF</span>
                      )}
                      <span className={styles.chipName}>
                        {f.file.name.length > 16 ? f.file.name.slice(0, 13) + "..." : f.file.name}
                      </span>
                      <button onClick={() => removeFile(f.id)} className={styles.chipRemove}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>

                <button onClick={handleAnalyze} className={styles.primaryBtn}>
                  Analyze {files.length} file{files.length !== 1 ? "s" : ""}
                </button>
              </>
            )}
          </section>
        )}

        {/* Loading */}
        {(state === "analyzing" || state === "generating") && (
          <section className={styles.loadingSection}>
            <div className={styles.spinner} />
            <p>{state === "analyzing" ? "Analyzing materials..." : `Generating ${numQuestions} questions...`}</p>
          </section>
        )}

        {/* Analysis */}
        {state === "analysis" && analysis && (
          <section className={styles.analysisSection}>
            <h2 className={styles.sectionTitle}>Analysis</h2>

            <div className={styles.cards}>
              <div className={styles.card}>
                <h3>Topic Coverage</h3>
                <div className={styles.topics}>
                  {analysis.topics.slice(0, 5).map((t) => (
                    <div key={t.topic} className={styles.topicRow}>
                      <span className={styles.topicName}>{t.topic}</span>
                      <div className={styles.topicBar}>
                        <div className={styles.topicFill} style={{ width: `${t.percentage}%` }} />
                      </div>
                      <span className={styles.topicPct}>{t.percentage}%</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={styles.card}>
                <h3>Style</h3>
                <ul className={styles.infoList}>
                  <li><span>Questions:</span> {analysis.stylePatterns.isWordyQuestions ? "Wordy" : "Concise"}</li>
                  <li><span>Math:</span> {analysis.stylePatterns.isCalculusHeavy ? "Calculus" : "Algebra"}</li>
                  {analysis.stylePatterns.significantFigures && (
                    <li><span>Sig figs:</span> {analysis.stylePatterns.significantFigures}</li>
                  )}
                  <li><span>Difficulty:</span> {analysis.difficultyLevel}</li>
                </ul>
              </div>

              {analysis.stylePatterns.commonTraps.length > 0 && (
                <div className={styles.card}>
                  <h3>Common Traps</h3>
                  <ul className={styles.trapsList}>
                    {analysis.stylePatterns.commonTraps.slice(0, 3).map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className={styles.generateRow}>
              <label className={styles.qLabel}>
                Questions:
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={numQuestions}
                  onChange={(e) => setNumQuestions(parseInt(e.target.value) || 10)}
                  className={styles.qInput}
                />
              </label>
              <button onClick={handleGenerate} className={styles.primaryBtn}>
                Generate Exam
              </button>
            </div>
          </section>
        )}

        {/* Exam */}
        {state === "exam" && exam && (
          <section className={styles.examSection}>
            <div className={styles.examBar}>
              <h2>{exam.title}</h2>
              <span className={styles.examMeta}>{exam.totalPoints} pts | {exam.timeLimit}</span>
            </div>

            <div className={styles.questions}>
              {exam.questions.map((q) => (
                <article key={q.number} className={styles.question}>
                  <header className={styles.qHead}>
                    <span className={styles.qNum}>Q{q.number}</span>
                    <span className={styles.qPts}>{q.points} pts</span>
                  </header>

                  <p className={styles.qText}>{q.question}</p>

                  {q.options && (
                    <div className={styles.options}>
                      {q.options.map((opt, i) => (
                        <div key={i} className={styles.option}>{opt}</div>
                      ))}
                    </div>
                  )}

                  <details className={styles.solutionDetails}>
                    <summary>Show solution</summary>
                    <div className={styles.solutionContent}>
                      <p className={styles.solutionText}>{q.solution}</p>
                      <div className={styles.rationale}>
                        <span className={styles.rationaleLabel}>Why this question?</span>
                        <p>{q.rationalization}</p>
                      </div>
                    </div>
                  </details>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
