"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Image from "next/image";
import styles from "./page.module.css";
import { AnalysisResult, GeneratedExam } from "@/lib/gemini/client";
import jsPDF from "jspdf";

type AppState = "ready" | "analyzing" | "analysis" | "generating" | "exam" | "taking";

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

interface UserAnswer {
  questionNum: number;
  answer: string;
  isCorrect?: boolean;
}

const ACCEPTED_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

const PROGRESS_STAGES = {
  analyzing: [
    { pct: 10, msg: "Reading documents..." },
    { pct: 30, msg: "Extracting content..." },
    { pct: 50, msg: "Identifying topics..." },
    { pct: 70, msg: "Detecting patterns..." },
    { pct: 85, msg: "Finalizing analysis..." },
  ],
  generating: [
    { pct: 10, msg: "Processing analysis..." },
    { pct: 25, msg: "Matching format..." },
    { pct: 45, msg: "Generating questions..." },
    { pct: 65, msg: "Creating solutions..." },
    { pct: 80, msg: "Formatting exam..." },
    { pct: 92, msg: "Almost there..." },
  ],
};

export default function Home() {
  const [state, setState] = useState<AppState>("ready");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [fileData, setFileData] = useState<FileData[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [exam, setExam] = useState<GeneratedExam | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [numQuestions, setNumQuestions] = useState(10);
  const [userAnswers, setUserAnswers] = useState<UserAnswer[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [progress, setProgress] = useState({ pct: 0, msg: "" });
  const examRef = useRef<HTMLDivElement>(null);
  const progressInterval = useRef<NodeJS.Timeout | null>(null);

  // Progress bar simulation
  useEffect(() => {
    if (state === "analyzing" || state === "generating") {
      const stages = PROGRESS_STAGES[state];
      let stageIndex = 0;
      setProgress(stages[0]);

      progressInterval.current = setInterval(() => {
        stageIndex++;
        if (stageIndex < stages.length) {
          setProgress(stages[stageIndex]);
        }
      }, 3000); // Move to next stage every 3 seconds

      return () => {
        if (progressInterval.current) clearInterval(progressInterval.current);
      };
    } else {
      setProgress({ pct: 0, msg: "" });
    }
  }, [state]);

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
      // Auto-set question count if detected from practice test
      if (data.analysis.detectedQuestionCount) {
        setNumQuestions(data.analysis.detectedQuestionCount);
      }
      setState("analysis");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
      setState("ready");
    }
  };

  const handleQuickGenerate = async () => {
    if (files.length === 0) return;
    setState("generating");
    setError(null);

    try {
      const converted = await convertFilesToBase64(files);
      setFileData(converted);

      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: converted, skipAnalysis: true, options: { numQuestions } }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed");

      setExam(data.exam);
      if (data.analysis) setAnalysis(data.analysis);
      setState("exam");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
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
    setUserAnswers([]);
    setShowResults(false);
  };

  const startTakingExam = () => {
    if (!exam) return;
    setUserAnswers(exam.questions.map((q) => ({ questionNum: q.number, answer: "" })));
    setShowResults(false);
    setState("taking");
  };

  const updateAnswer = (questionNum: number, answer: string) => {
    setUserAnswers((prev) =>
      prev.map((a) => (a.questionNum === questionNum ? { ...a, answer } : a))
    );
  };

  const submitExam = async () => {
    if (!exam) return;

    const graded = userAnswers.map((ua) => {
      const q = exam.questions.find((x) => x.number === ua.questionNum);
      if (!q) return ua;

      if (q.type === "multiple-choice" && q.options) {
        const correctLetter = q.solution.match(/^([A-D])/i)?.[1]?.toUpperCase();
        const userLetter = ua.answer.toUpperCase();
        return { ...ua, isCorrect: correctLetter === userLetter };
      }
      return ua;
    });

    setUserAnswers(graded);
    setShowResults(true);
  };

  const exportPDF = () => {
    if (!exam) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 20;
    const maxWidth = pageWidth - margin * 2;
    let y = margin;

    // Convert LaTeX and special chars to ASCII (jsPDF default font doesn't support Unicode well)
    const cleanText = (text: string): string => {
      return text
        // LaTeX delimiters
        .replace(/\$\$(.*?)\$\$/g, '$1')
        .replace(/\$(.*?)\$/g, '$1')
        // LaTeX commands to ASCII
        .replace(/\\frac\{(.*?)\}\{(.*?)\}/g, '($1)/($2)')
        .replace(/\\sqrt\{(.*?)\}/g, 'sqrt($1)')
        .replace(/\\times/g, 'x')
        .replace(/\\cdot/g, '*')
        .replace(/\\div/g, '/')
        .replace(/\\pm/g, '+/-')
        .replace(/\\leq/g, '<=')
        .replace(/\\geq/g, '>=')
        .replace(/\\neq/g, '!=')
        .replace(/\\approx/g, '~')
        .replace(/\\infty/g, 'infinity')
        .replace(/\\pi/g, 'pi')
        .replace(/\\theta/g, 'theta')
        .replace(/\\alpha/g, 'alpha')
        .replace(/\\beta/g, 'beta')
        .replace(/\\gamma/g, 'gamma')
        .replace(/\\delta/g, 'delta')
        .replace(/\\Delta/g, 'Delta')
        .replace(/\\mu/g, 'mu')
        .replace(/\\sum/g, 'sum')
        .replace(/\\int/g, 'integral')
        // Superscripts and subscripts
        .replace(/\^(\d)/g, '^$1')
        .replace(/\^\{(.*?)\}/g, '^($1)')
        .replace(/_(\d)/g, '_$1')
        .replace(/_\{(.*?)\}/g, '_($1)')
        // Clean up remaining LaTeX
        .replace(/\\[a-zA-Z]+/g, '')
        .replace(/\{|\}/g, '')
        // Replace problematic Unicode with ASCII
        .replace(/[μµ]/g, 'mu')
        .replace(/[×]/g, 'x')
        .replace(/[÷]/g, '/')
        .replace(/[±]/g, '+/-')
        .replace(/[≤]/g, '<=')
        .replace(/[≥]/g, '>=')
        .replace(/[≠]/g, '!=')
        .replace(/[≈]/g, '~')
        .replace(/[π]/g, 'pi')
        .replace(/[θ]/g, 'theta')
        .replace(/[α]/g, 'alpha')
        .replace(/[β]/g, 'beta')
        .replace(/[γ]/g, 'gamma')
        .replace(/[δΔ]/g, 'delta')
        .replace(/[∞]/g, 'infinity')
        // Remove any remaining non-ASCII
        .replace(/[^\x00-\x7F]/g, '')
        .trim();
    };

    const checkPageBreak = (needed: number) => {
      if (y + needed > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
    };

    const addLine = (text: string, fontSize: number, isBold: boolean = false, indent: number = 0) => {
      const cleaned = cleanText(text);
      doc.setFontSize(fontSize);
      doc.setFont("helvetica", isBold ? "bold" : "normal");

      const lines = doc.splitTextToSize(cleaned, maxWidth - indent);
      const lineHeight = fontSize * 0.5; // Increased line height

      lines.forEach((line: string) => {
        checkPageBreak(lineHeight + 2);
        doc.text(line, margin + indent, y);
        y += lineHeight;
      });
      y += 3; // Paragraph spacing
    };

    // Title
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text(exam.title, margin, y);
    y += 10;

    // Meta info
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100);
    doc.text(`Total Points: ${exam.totalPoints}  •  Time Limit: ${exam.timeLimit}`, margin, y);
    y += 8;

    // Instructions
    if (exam.instructions) {
      doc.setTextColor(60);
      addLine(exam.instructions, 10);
    }

    // Divider
    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 12;
    doc.setTextColor(0);

    // Questions
    exam.questions.forEach((q, idx) => {
      checkPageBreak(40); // Ensure space for question header

      // Question number and points
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.text(`${q.number}.`, margin, y);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(100);
      doc.text(`(${q.points} pts)`, margin + 12, y);
      doc.setTextColor(0);
      y += 6;

      // Question text
      addLine(q.question, 11, false, 0);

      // Options
      if (q.options && q.options.length > 0) {
        y += 2;
        q.options.forEach((opt) => {
          checkPageBreak(8);
          addLine(opt, 10, false, 8);
        });
      }

      // Answer space for free response
      if (!q.options || q.options.length === 0) {
        y += 4;
        doc.setDrawColor(200);
        for (let i = 0; i < 4; i++) {
          checkPageBreak(10);
          doc.line(margin, y, pageWidth - margin, y);
          y += 10;
        }
      }

      y += 10; // Space between questions
    });

    // Answer Key
    doc.addPage();
    y = margin;

    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text("ANSWER KEY", margin, y);
    y += 12;

    doc.setDrawColor(180);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    exam.questions.forEach((q) => {
      checkPageBreak(25);

      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.text(`${q.number}.`, margin, y);
      y += 5;

      doc.setFont("helvetica", "normal");
      addLine(q.solution, 10, false, 0);
      y += 5;
    });

    doc.save(`${exam.title.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`);
  };

  const mcqScore = userAnswers.filter((a) => a.isCorrect === true).length;
  const mcqTotal = userAnswers.filter((a) => a.isCorrect !== undefined).length;

  return (
    <div className={styles.app}>
      {/* Header */}
      <header className={styles.header}>
        <button className={styles.brand} onClick={handleReset}>
          <Image src="/JEFF_transparent-removebg-preview.png" alt="JEFF" width={28} height={28} />
          <span>JEFF</span>
        </button>
        {state !== "ready" && (
          <button onClick={handleReset} className={styles.newBtn}>New</button>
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

                <div className={styles.actionRow}>
                  <button onClick={handleAnalyze} className={styles.secondaryBtn}>
                    Analyze First
                  </button>
                  <button onClick={handleQuickGenerate} className={styles.primaryBtn}>
                    Generate Exam
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {/* Loading with Progress Bar */}
        {(state === "analyzing" || state === "generating") && (
          <section className={styles.loadingSection}>
            <div className={styles.progressContainer}>
              <div className={styles.progressHeader}>
                <span className={styles.progressLabel}>
                  {state === "analyzing" ? "Analyzing" : "Generating"}
                </span>
                <span className={styles.progressPct}>{progress.pct}%</span>
              </div>
              <div className={styles.progressTrack}>
                <div
                  className={styles.progressFill}
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
              <p className={styles.progressMsg}>{progress.msg}</p>
            </div>
          </section>
        )}

        {/* Analysis */}
        {state === "analysis" && analysis && (
          <section className={styles.analysisSection}>
            <h2 className={styles.sectionTitle}>Analysis</h2>

            <div className={styles.cards}>
              <div className={styles.card}>
                <h3>Topics</h3>
                <div className={styles.topics}>
                  {analysis.topics.slice(0, 5).map((t) => (
                    <div key={t.topic} className={styles.topicRow}>
                      <span className={styles.topicName} title={t.topic}>{t.topic}</span>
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
                  <li><span>Format</span><span>{analysis.questionStyle?.prefersSituational ? "Situational" : "Direct"}</span></li>
                  <li><span>Difficulty</span><span>{analysis.difficultyLevel}</span></li>
                </ul>
                {analysis.styleObservations && analysis.styleObservations.length > 0 && (
                  <ul className={styles.trapsList}>
                    {analysis.styleObservations.slice(0, 3).map((obs: string) => (
                      <li key={obs} title={obs}>{obs}</li>
                    ))}
                  </ul>
                )}
              </div>

              {analysis.questionStyle?.commonPatterns && analysis.questionStyle.commonPatterns.length > 0 && (
                <div className={styles.card}>
                  <h3>Common Patterns</h3>
                  <ul className={styles.trapsList}>
                    {analysis.questionStyle.commonPatterns.slice(0, 3).map((p: string) => (
                      <li key={p} title={p}>{p}</li>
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

        {/* Exam Preview */}
        {state === "exam" && exam && (
          <section className={styles.examSection}>
            <div className={styles.examBar}>
              <div>
                <h2>{exam.title}</h2>
                <span className={styles.examMeta}>{exam.totalPoints} pts | {exam.timeLimit}</span>
              </div>
              <div className={styles.examActions}>
                <button onClick={exportPDF} className={styles.secondaryBtn}>Export PDF</button>
                <button onClick={startTakingExam} className={styles.primaryBtn}>Take Exam</button>
              </div>
            </div>

            <div className={styles.questions} ref={examRef}>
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

        {/* Taking Exam */}
        {state === "taking" && exam && (
          <section className={styles.takingSection}>
            <div className={styles.examBar}>
              <div>
                <h2>{exam.title}</h2>
                {showResults && (
                  <span className={styles.scoreDisplay}>
                    MCQ Score: {mcqScore}/{mcqTotal}
                  </span>
                )}
              </div>
              <div className={styles.examActions}>
                {!showResults ? (
                  <button onClick={submitExam} className={styles.primaryBtn}>Submit</button>
                ) : (
                  <button onClick={() => setState("exam")} className={styles.secondaryBtn}>Back to Review</button>
                )}
              </div>
            </div>

            <div className={styles.questions}>
              {exam.questions.map((q) => {
                const ua = userAnswers.find((a) => a.questionNum === q.number);
                const showFeedback = showResults && ua?.isCorrect !== undefined;

                return (
                  <article
                    key={q.number}
                    className={`${styles.question} ${showFeedback ? (ua?.isCorrect ? styles.correct : styles.incorrect) : ""}`}
                  >
                    <header className={styles.qHead}>
                      <span className={styles.qNum}>Q{q.number}</span>
                      <span className={styles.qPts}>{q.points} pts</span>
                    </header>

                    <p className={styles.qText}>{q.question}</p>

                    {q.options ? (
                      <div className={styles.mcqOptions}>
                        {q.options.map((opt, i) => {
                          const letter = String.fromCharCode(65 + i);
                          const isSelected = ua?.answer === letter;
                          return (
                            <label
                              key={i}
                              className={`${styles.mcqOption} ${isSelected ? styles.selected : ""}`}
                            >
                              <input
                                type="radio"
                                name={`q${q.number}`}
                                value={letter}
                                checked={isSelected}
                                onChange={() => updateAnswer(q.number, letter)}
                                disabled={showResults}
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : (
                      <textarea
                        className={styles.answerInput}
                        placeholder="Your answer..."
                        value={ua?.answer || ""}
                        onChange={(e) => updateAnswer(q.number, e.target.value)}
                        disabled={showResults}
                        rows={4}
                      />
                    )}

                    {showResults && (
                      <div className={styles.feedbackBox}>
                        <strong>Solution:</strong>
                        <p>{q.solution}</p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
