"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import type { GeneratedCluster, ClusterItem } from "@/lib/cluster/types";
import styles from "../page.module.css";

interface ClusterTakerProps {
    generated: GeneratedCluster;
    onFinish: () => void;
}

interface ItemAnswer {
    itemNumber: number;
    answer: string;
    isCorrect?: boolean;
    isPartial?: boolean;
    selfGraded?: boolean;
}

export default function ClusterTaker({
    generated,
    onFinish,
}: ClusterTakerProps) {
    const { cluster } = generated;
    const [answers, setAnswers] = useState<ItemAnswer[]>(
        cluster.items.map((item) => ({
            itemNumber: item.number,
            answer: "",
        }))
    );
    const [submitted, setSubmitted] = useState(false);
    const [timeElapsed, setTimeElapsed] = useState(0);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Timer
    useEffect(() => {
        if (submitted) {
            if (timerRef.current) clearInterval(timerRef.current);
            return;
        }
        timerRef.current = setInterval(() => {
            setTimeElapsed((prev) => prev + 1);
        }, 1000);
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [submitted]);

    const updateAnswer = useCallback(
        (itemNumber: number, answer: string) => {
            setAnswers((prev) =>
                prev.map((a) =>
                    a.itemNumber === itemNumber ? { ...a, answer } : a
                )
            );
        },
        []
    );

    const handleSubmit = useCallback(() => {
        // Auto-grade MC items
        setAnswers((prev) =>
            prev.map((a) => {
                const item = cluster.items.find(
                    (i) => i.number === a.itemNumber
                );
                if (!item || item.type !== "multiple-choice") return a;

                // Extract correct option number from solution
                const correctMatch = item.solution.match(/\((\d)\)/);
                const correct = correctMatch ? correctMatch[1] : null;

                return {
                    ...a,
                    isCorrect: a.answer === correct,
                    selfGraded: true,
                };
            })
        );
        setSubmitted(true);
    }, [cluster.items]);

    const selfGrade = useCallback(
        (
            itemNumber: number,
            grade: "correct" | "partial" | "incorrect"
        ) => {
            setAnswers((prev) =>
                prev.map((a) =>
                    a.itemNumber === itemNumber
                        ? {
                              ...a,
                              isCorrect: grade === "correct",
                              isPartial: grade === "partial",
                              selfGraded: true,
                          }
                        : a
                )
            );
        },
        []
    );

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, "0")}`;
    };

    const score = answers.filter((a) => a.isCorrect).length;
    const partialCount = answers.filter((a) => a.isPartial).length;
    const gradedCount = answers.filter((a) => a.selfGraded).length;

    return (
        <div className={styles.clusterTaker}>
            {/* Timer bar */}
            <div className={styles.takerBar}>
                <span className={styles.takerTimer}>
                    ⏱ {formatTime(timeElapsed)}
                </span>
                <span className={styles.takerTitle}>
                    {cluster.stimulus.title}
                </span>
                {submitted ? (
                    <span className={styles.takerScore}>
                        {score}/{cluster.items.length} correct
                        {partialCount > 0 && ` + ${partialCount} partial`}
                    </span>
                ) : (
                    <button
                        onClick={handleSubmit}
                        className={styles.btnPrimary}
                    >
                        Submit
                    </button>
                )}
            </div>

            {/* Stimulus — always visible */}
            <div className={styles.stimulusCardCompact}>
                <h3>{cluster.stimulus.title}</h3>
                <p>{cluster.stimulus.phenomenon}</p>
                {cluster.stimulus.dataElements.map((data, i) => (
                    <div key={i} className={styles.dataElement}>
                        <span className={styles.dataTypeBadge}>
                            {data.type}
                        </span>
                        <strong>{data.label}</strong>
                        <pre className={styles.dataContent}>{data.content}</pre>
                    </div>
                ))}
            </div>

            {/* Items */}
            <div className={styles.takerItems}>
                {cluster.items.map((item) => {
                    const answer = answers.find(
                        (a) => a.itemNumber === item.number
                    );
                    return (
                        <TakerItemCard
                            key={item.number}
                            item={item}
                            answer={answer!}
                            submitted={submitted}
                            onUpdateAnswer={updateAnswer}
                            onSelfGrade={selfGrade}
                        />
                    );
                })}
            </div>

            {/* Finish */}
            {submitted && gradedCount === cluster.items.length && (
                <div className={styles.finishBar}>
                    <button onClick={onFinish} className={styles.btnPrimary}>
                        ← Back to Cluster
                    </button>
                </div>
            )}
        </div>
    );
}

function TakerItemCard({
    item,
    answer,
    submitted,
    onUpdateAnswer,
    onSelfGrade,
}: {
    item: ClusterItem;
    answer: ItemAnswer;
    submitted: boolean;
    onUpdateAnswer: (num: number, val: string) => void;
    onSelfGrade: (num: number, grade: "correct" | "partial" | "incorrect") => void;
}) {
    const isMC = item.type === "multiple-choice";

    const resultClass = answer.selfGraded
        ? answer.isCorrect
            ? styles.itemCorrect
            : answer.isPartial
              ? styles.itemPartial
              : styles.itemIncorrect
        : "";

    return (
        <div className={`${styles.takerItem} ${resultClass}`}>
            <div className={styles.itemHeader}>
                <span className={styles.itemNumber}>{item.number}</span>
                <span
                    className={`${styles.itemTypeBadge} ${isMC ? styles.badgeMC : styles.badgeCR}`}
                >
                    {isMC ? "MC" : "CR"}
                </span>
                <span className={styles.itemPoints}>
                    {item.points} pt{item.points > 1 ? "s" : ""}
                </span>
            </div>

            <p className={styles.itemQuestion}>{item.question}</p>

            {/* MC: radio buttons */}
            {isMC && item.options && (
                <div className={styles.mcOptionsInteractive}>
                    {item.options.map((opt, i) => {
                        const optNum = String(i + 1);
                        return (
                            <label
                                key={i}
                                className={`${styles.mcRadio} ${
                                    submitted && answer.answer === optNum
                                        ? answer.isCorrect
                                            ? styles.radioCorrect
                                            : styles.radioIncorrect
                                        : ""
                                }`}
                            >
                                <input
                                    type="radio"
                                    name={`item-${item.number}`}
                                    value={optNum}
                                    checked={answer.answer === optNum}
                                    disabled={submitted}
                                    onChange={() =>
                                        onUpdateAnswer(item.number, optNum)
                                    }
                                />
                                <span>{opt}</span>
                            </label>
                        );
                    })}
                </div>
            )}

            {/* CR: textarea */}
            {!isMC && (
                <>
                    {item.responseFormat && (
                        <div className={styles.crFormatHint}>
                            Response: {item.responseFormat}
                            {item.expectedLength === "extended" &&
                                " (extended)"}
                        </div>
                    )}
                    <textarea
                        className={styles.crTextarea}
                        value={answer.answer}
                        onChange={(e) =>
                            onUpdateAnswer(item.number, e.target.value)
                        }
                        disabled={submitted}
                        placeholder={
                            item.responseFormat === "calculate"
                                ? "Show your work..."
                                : item.responseFormat === "cer"
                                  ? "Claim: ...\nEvidence: ...\nReasoning: ..."
                                  : "Your answer..."
                        }
                        rows={item.expectedLength === "extended" ? 6 : 3}
                    />
                </>
            )}

            {/* Post-submit: solution + self-grading for CR */}
            {submitted && (
                <div className={styles.solutionBlock}>
                    <div className={styles.solutionSection}>
                        <strong>Solution:</strong>
                        <p>{item.solution}</p>
                    </div>
                    <div className={styles.solutionSection}>
                        <strong>Why:</strong>
                        <p>{item.rationalization}</p>
                    </div>

                    {/* Self-grade for CR items */}
                    {!isMC && !answer.selfGraded && (
                        <div className={styles.selfGradeRow}>
                            <span>Grade yourself:</span>
                            <button
                                className={styles.gradeBtn}
                                onClick={() =>
                                    onSelfGrade(item.number, "correct")
                                }
                            >
                                ✓ Correct
                            </button>
                            <button
                                className={styles.gradeBtn}
                                onClick={() =>
                                    onSelfGrade(item.number, "partial")
                                }
                            >
                                ½ Partial
                            </button>
                            <button
                                className={styles.gradeBtn}
                                onClick={() =>
                                    onSelfGrade(item.number, "incorrect")
                                }
                            >
                                ✗ Incorrect
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
