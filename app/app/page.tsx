"use client";

import { useState, useCallback } from "react";
import styles from "./page.module.css";
import BatchUploader, { UploadedFile } from "@/components/upload/BatchUploader";
import TopicChart from "@/components/analysis/TopicChart";
import StyleInsights from "@/components/analysis/StyleInsights";
import DualPaneLayout from "@/components/exam/DualPaneLayout";
import { AnalysisResult, GeneratedExam } from "@/lib/gemini/client";
import Link from "next/link";

type AppState = "upload" | "analyzing" | "analysis" | "generating" | "exam";

interface FileData {
    base64: string;
    mimeType: string;
    name: string;
}

export default function AppPage() {
    const [state, setState] = useState<AppState>("upload");
    const [files, setFiles] = useState<UploadedFile[]>([]);
    const [fileData, setFileData] = useState<FileData[]>([]);
    const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
    const [exam, setExam] = useState<GeneratedExam | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [numQuestions, setNumQuestions] = useState(10);
    const [examTitle, setExamTitle] = useState("Practice Exam");

    const handleFilesReady = useCallback((uploadedFiles: UploadedFile[]) => {
        setFiles(uploadedFiles);
        setError(null);
    }, []);

    const convertFilesToBase64 = async (
        uploadedFiles: UploadedFile[]
    ): Promise<FileData[]> => {
        const converted: FileData[] = [];
        for (const uf of uploadedFiles) {
            const arrayBuffer = await uf.file.arrayBuffer();
            const base64 = Buffer.from(arrayBuffer).toString("base64");
            converted.push({
                base64,
                mimeType: uf.file.type,
                name: uf.file.name,
            });
        }
        return converted;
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

            if (!response.ok) {
                throw new Error(data.error || "Analysis failed");
            }

            setAnalysis(data.analysis);
            setState("analysis");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Analysis failed");
            setState("upload");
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
                body: JSON.stringify({
                    files: fileData,
                    analysis,
                    options: {
                        numQuestions,
                        examTitle,
                    },
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Generation failed");
            }

            setExam(data.exam);
            setState("exam");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Generation failed");
            setState("analysis");
        }
    };

    const handleExport = (type: "exam" | "key" | "both") => {
        // For now, trigger print dialog
        // TODO: Implement proper PDF export with jspdf
        window.print();
    };

    const handleReset = () => {
        setState("upload");
        setFiles([]);
        setFileData([]);
        setAnalysis(null);
        setExam(null);
        setError(null);
    };

    return (
        <div className={styles.container}>
            {/* Header */}
            <header className={styles.header}>
                <Link href="/" className={styles.logo}>
                    J.E.F.F.
                </Link>
                {state !== "upload" && (
                    <button onClick={handleReset} className={styles.resetBtn}>
                        Start Over
                    </button>
                )}
            </header>

            {/* Error Banner */}
            {error && (
                <div className={styles.errorBanner}>
                    <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                    >
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="8" x2="12" y2="12" />
                        <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                    {error}
                </div>
            )}

            {/* Upload State */}
            {state === "upload" && (
                <main className={styles.uploadSection}>
                    <div className={styles.uploadHeader}>
                        <h1>Upload Your Materials</h1>
                        <p>
                            Add your notes, past exams, and study guides. JEFF will analyze
                            them to create a personalized practice exam.
                        </p>
                    </div>
                    <BatchUploader onFilesReady={handleFilesReady} />
                    {files.length > 0 && (
                        <button onClick={handleAnalyze} className={styles.analyzeBtn}>
                            Analyze {files.length} File{files.length !== 1 ? "s" : ""}
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <line x1="5" y1="12" x2="19" y2="12" />
                                <polyline points="12 5 19 12 12 19" />
                            </svg>
                        </button>
                    )}
                </main>
            )}

            {/* Analyzing State */}
            {state === "analyzing" && (
                <main className={styles.loadingSection}>
                    <div className={styles.spinner} />
                    <h2>Analyzing Your Materials</h2>
                    <p>
                        JEFF is extracting topics, patterns, and instructor tendencies...
                    </p>
                </main>
            )}

            {/* Analysis State */}
            {state === "analysis" && analysis && (
                <main className={styles.analysisSection}>
                    <div className={styles.analysisHeader}>
                        <h1>Analysis Complete</h1>
                        <p>
                            Here&apos;s what JEFF found in your materials. Customize your exam
                            settings below.
                        </p>
                    </div>

                    <div className={styles.analysisGrid}>
                        <TopicChart topics={analysis.topics} />
                        <StyleInsights
                            stylePatterns={analysis.stylePatterns}
                            instructorTendencies={analysis.instructorTendencies}
                            difficultyLevel={analysis.difficultyLevel}
                        />
                    </div>

                    {analysis.recommendations.length > 0 && (
                        <div className={styles.recommendations}>
                            <h3>Recommendations</h3>
                            <ul>
                                {analysis.recommendations.map((rec, idx) => (
                                    <li key={idx}>{rec}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className={styles.examOptions}>
                        <h3>Exam Settings</h3>
                        <div className={styles.optionsGrid}>
                            <div className={styles.optionField}>
                                <label htmlFor="examTitle">Exam Title</label>
                                <input
                                    id="examTitle"
                                    type="text"
                                    value={examTitle}
                                    onChange={(e) => setExamTitle(e.target.value)}
                                />
                            </div>
                            <div className={styles.optionField}>
                                <label htmlFor="numQuestions">Number of Questions</label>
                                <input
                                    id="numQuestions"
                                    type="number"
                                    min={5}
                                    max={50}
                                    value={numQuestions}
                                    onChange={(e) => setNumQuestions(parseInt(e.target.value) || 10)}
                                />
                            </div>
                        </div>
                        <button onClick={handleGenerate} className={styles.generateBtn}>
                            Generate Practice Exam
                            <svg
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <polygon points="5 3 19 12 5 21 5 3" />
                            </svg>
                        </button>
                    </div>
                </main>
            )}

            {/* Generating State */}
            {state === "generating" && (
                <main className={styles.loadingSection}>
                    <div className={styles.spinner} />
                    <h2>Generating Your Exam</h2>
                    <p>
                        JEFF is creating {numQuestions} isomorphic questions with solutions...
                    </p>
                </main>
            )}

            {/* Exam State */}
            {state === "exam" && exam && (
                <main className={styles.examSection}>
                    <DualPaneLayout exam={exam} onExport={handleExport} />
                </main>
            )}
        </div>
    );
}
