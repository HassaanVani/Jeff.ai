"use client";

import styles from "./StyleInsights.module.css";
import { QuestionStyle } from "@/lib/gemini/client";

interface StyleInsightsProps {
    questionStyle?: QuestionStyle;
    styleObservations?: string[];
    instructorTendencies: string[];
    difficultyLevel: string;
}

export default function StyleInsights({
    questionStyle,
    styleObservations,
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
                    <span className={styles.cardValue}>
                        {difficultyLevel}
                    </span>
                </div>

                {/* Question Style */}
                <div className={styles.card}>
                    <span className={styles.cardLabel}>Question Style</span>
                    <span className={styles.cardValue}>
                        {questionStyle?.prefersSituational ? "Situational" : "Direct"}
                    </span>
                </div>
            </div>

            {/* Style Observations */}
            {styleObservations && styleObservations.length > 0 && (
                <div className={styles.section}>
                    <h4 className={styles.sectionTitle}>Style Observations</h4>
                    <ul className={styles.tendenciesList}>
                        {styleObservations.map((obs) => (
                            <li key={obs}>{obs}</li>
                        ))}
                    </ul>
                </div>
            )}

            {/* Question Types */}
            {questionStyle?.questionTypes && questionStyle.questionTypes.length > 0 && (
                <div className={styles.section}>
                    <h4 className={styles.sectionTitle}>Question Types</h4>
                    <div className={styles.questionTypes}>
                        {questionStyle.questionTypes.map(({ type, frequency }) => (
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
            )}

            {/* Common Patterns */}
            {questionStyle?.commonPatterns && questionStyle.commonPatterns.length > 0 && (
                <div className={styles.section}>
                    <h4 className={styles.sectionTitle}>Common Patterns</h4>
                    <ul className={styles.trapsList}>
                        {questionStyle.commonPatterns.map((pattern) => (
                            <li key={pattern}>{pattern}</li>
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
