"use client";

import styles from "./StyleInsights.module.css";
import { StylePattern } from "@/lib/gemini/client";

interface StyleInsightsProps {
    stylePatterns: StylePattern;
    instructorTendencies: string[];
    difficultyLevel: string;
}

export default function StyleInsights({
    stylePatterns,
    instructorTendencies,
    difficultyLevel,
}: StyleInsightsProps) {
    return (
        <div className={styles.container}>
            <h3 className={styles.title}>Style Analysis</h3>

            <div className={styles.grid}>
                {/* Difficulty Level */}
                <div className={styles.card}>
                    <span className={styles.cardLabel}>Difficulty</span>
                    <span className={`${styles.difficulty} ${styles[difficultyLevel]}`}>
                        {difficultyLevel.charAt(0).toUpperCase() + difficultyLevel.slice(1)}
                    </span>
                </div>

                {/* Question Length */}
                <div className={styles.card}>
                    <span className={styles.cardLabel}>Question Length</span>
                    <span className={styles.cardValue}>
                        {stylePatterns.averageQuestionLength.charAt(0).toUpperCase() +
                            stylePatterns.averageQuestionLength.slice(1)}
                    </span>
                </div>

                {/* Sig Figs */}
                {stylePatterns.significantFigures && (
                    <div className={styles.card}>
                        <span className={styles.cardLabel}>Sig Figs Required</span>
                        <span className={styles.cardValue}>
                            {stylePatterns.significantFigures}
                        </span>
                    </div>
                )}

                {/* Math Style */}
                <div className={styles.card}>
                    <span className={styles.cardLabel}>Math Style</span>
                    <span className={styles.cardValue}>
                        {stylePatterns.isCalculusHeavy ? "Calculus-heavy" : "Algebra-focused"}
                    </span>
                </div>
            </div>

            {/* Question Types */}
            <div className={styles.section}>
                <h4 className={styles.sectionTitle}>Question Types</h4>
                <div className={styles.questionTypes}>
                    {stylePatterns.questionTypes.map(({ type, frequency }) => (
                        <div key={type} className={styles.questionType}>
                            <span className={styles.typeName}>{type}</span>
                            <div className={styles.typeBar}>
                                <div
                                    className={styles.typeFill}
                                    style={{ width: `${frequency}%` }}
                                />
                            </div>
                            <span className={styles.typePercent}>{frequency}%</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Common Traps */}
            {stylePatterns.commonTraps.length > 0 && (
                <div className={styles.section}>
                    <h4 className={styles.sectionTitle}>
                        <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                        >
                            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                            <line x1="12" y1="9" x2="12" y2="13" />
                            <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                        Common Traps
                    </h4>
                    <ul className={styles.trapsList}>
                        {stylePatterns.commonTraps.map((trap) => (
                            <li key={trap}>{trap}</li>
                        ))}
                    </ul>
                </div>
            )}

            {/* Instructor Tendencies */}
            {instructorTendencies.length > 0 && (
                <div className={styles.section}>
                    <h4 className={styles.sectionTitle}>Instructor Tendencies</h4>
                    <ul className={styles.tendenciesList}>
                        {instructorTendencies.map((tendency) => (
                            <li key={tendency}>{tendency}</li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
