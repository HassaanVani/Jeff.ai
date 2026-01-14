"use client";

import { useState } from "react";
import styles from "./DualPaneLayout.module.css";
import { GeneratedExam, ExamQuestion } from "@/lib/gemini/client";

interface DualPaneLayoutProps {
    exam: GeneratedExam;
    onExport?: (type: "exam" | "key" | "both") => void;
}

export default function DualPaneLayout({ exam, onExport }: DualPaneLayoutProps) {
    const [activePane, setActivePane] = useState<"split" | "exam" | "key">("split");

    return (
        <div className={styles.container}>
            <div className={styles.toolbar}>
                <div className={styles.viewToggle}>
                    <button
                        className={`${styles.toggleBtn} ${activePane === "split" ? styles.active : ""}`}
                        onClick={() => setActivePane("split")}
                    >
                        Split View
                    </button>
                    <button
                        className={`${styles.toggleBtn} ${activePane === "exam" ? styles.active : ""}`}
                        onClick={() => setActivePane("exam")}
                    >
                        Exam Only
                    </button>
                    <button
                        className={`${styles.toggleBtn} ${activePane === "key" ? styles.active : ""}`}
                        onClick={() => setActivePane("key")}
                    >
                        Answer Key
                    </button>
                </div>
                <div className={styles.exportButtons}>
                    <button
                        className={styles.exportBtn}
                        onClick={() => onExport?.("exam")}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        Export Exam
                    </button>
                    <button
                        className={styles.exportBtn}
                        onClick={() => onExport?.("key")}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="7 10 12 15 17 10" />
                            <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        Export Key
                    </button>
                </div>
            </div>

            <div className={`${styles.panes} ${styles[activePane]}`}>
                {/* Exam Pane */}
                {(activePane === "split" || activePane === "exam") && (
                    <div className={styles.pane}>
                        <div className={styles.paneHeader}>
                            <h2>Practice Exam</h2>
                        </div>
                        <div className={styles.paneContent}>
                            <ExamView exam={exam} showSolutions={false} />
                        </div>
                    </div>
                )}

                {/* Answer Key Pane */}
                {(activePane === "split" || activePane === "key") && (
                    <div className={styles.pane}>
                        <div className={styles.paneHeader}>
                            <h2>Answer Key & Solutions</h2>
                        </div>
                        <div className={styles.paneContent}>
                            <ExamView exam={exam} showSolutions={true} />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

interface ExamViewProps {
    exam: GeneratedExam;
    showSolutions: boolean;
}

function ExamView({ exam, showSolutions }: ExamViewProps) {
    return (
        <div className={styles.examDocument}>
            <header className={styles.examHeader}>
                <h1>{exam.title}</h1>
                <div className={styles.examMeta}>
                    <span>Total Points: {exam.totalPoints}</span>
                    <span>Time Limit: {exam.timeLimit}</span>
                </div>
                <p className={styles.instructions}>{exam.instructions}</p>
            </header>

            <div className={styles.questions}>
                {exam.questions.map((question) => (
                    <QuestionBlock
                        key={question.number}
                        question={question}
                        showSolution={showSolutions}
                    />
                ))}
            </div>
        </div>
    );
}

interface QuestionBlockProps {
    question: ExamQuestion;
    showSolution: boolean;
}

function QuestionBlock({ question, showSolution }: QuestionBlockProps) {
    return (
        <div className={styles.question}>
            <div className={styles.questionHeader}>
                <span className={styles.questionNumber}>Question {question.number}</span>
                <span className={styles.questionPoints}>{question.points} pts</span>
            </div>

            <div className={styles.questionText}>{question.question}</div>

            {question.options && question.options.length > 0 && (
                <div className={styles.options}>
                    {question.options.map((option, idx) => (
                        <div key={idx} className={styles.option}>
                            {option}
                        </div>
                    ))}
                </div>
            )}

            {!showSolution && question.type !== "multiple-choice" && (
                <div className={styles.answerSpace}>
                    <span>Answer:</span>
                    <div className={styles.answerLines}>
                        {[...Array(3)].map((_, i) => (
                            <div key={i} className={styles.answerLine} />
                        ))}
                    </div>
                </div>
            )}

            {showSolution && (
                <div className={styles.solution}>
                    <div className={styles.solutionHeader}>Solution</div>
                    <div className={styles.solutionContent}>{question.solution}</div>

                    <div className={styles.rationalization}>
                        <div className={styles.rationalizationHeader}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" />
                                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                                <line x1="12" y1="17" x2="12.01" y2="17" />
                            </svg>
                            Why this question?
                        </div>
                        <p>{question.rationalization}</p>
                    </div>

                    {question.relatedTopics.length > 0 && (
                        <div className={styles.topics}>
                            {question.relatedTopics.map((topic, idx) => (
                                <span key={idx} className={styles.topicTag}>
                                    {topic}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
