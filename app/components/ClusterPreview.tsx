"use client";

import { useState } from "react";
import type { GeneratedCluster, ClusterItem } from "@/lib/cluster/types";
import { exportClusterJSON, exportClusterText, exportClusterPDF, exportClusterDOCX } from "@/lib/cluster/storage";
import styles from "../page.module.css";

interface ClusterPreviewProps {
    generated: GeneratedCluster;
    onStartTaking: () => void;
    onBack: () => void;
}

export default function ClusterPreview({
    generated,
    onStartTaking,
    onBack,
}: ClusterPreviewProps) {
    const [showSolutions, setShowSolutions] = useState(false);
    const { cluster, metadata } = generated;

    return (
        <div className={styles.clusterPreview}>
            {/* Validation warnings */}
            {!metadata.validationPassed && (
                <div className={styles.validationBar}>
                    <span className={styles.validationIcon}>⚠</span>
                    <span>
                        {metadata.validationIssues.length} validation{" "}
                        {metadata.validationIssues.length === 1
                            ? "issue"
                            : "issues"}{" "}
                        detected
                    </span>
                    <details className={styles.validationDetails}>
                        <summary>Details</summary>
                        <ul>
                            {metadata.validationIssues.map((issue, i) => (
                                <li key={i}>{issue}</li>
                            ))}
                        </ul>
                    </details>
                </div>
            )}

            {/* Header */}
            <div className={styles.clusterHeader}>
                <h2 className={styles.clusterTitle}>
                    {cluster.stimulus.title}
                </h2>
                <div className={styles.clusterMeta}>
                    <span className={styles.metaTag}>
                        {cluster.totalPoints} pts
                    </span>
                    <span className={styles.metaTag}>
                        {cluster.estimatedTime}
                    </span>
                    <span className={styles.metaTag}>
                        {cluster.difficultyLevel}
                    </span>
                    <span className={styles.metaTag}>
                        {cluster.items.length} items
                    </span>
                    {metadata.equationFirstMode && metadata.sourceEquation && (
                        <span className={styles.metaTagEquation}>
                            ⚡ {metadata.sourceEquation}
                        </span>
                    )}
                </div>
                <div className={styles.topicPills}>
                    {cluster.stimulus.physicsTopics.map((topic) => (
                        <span key={topic} className={styles.topicPill}>
                            {topic}
                        </span>
                    ))}
                </div>
            </div>

            {/* Stimulus */}
            <div className={styles.stimulusCard}>
                <h3 className={styles.stimulusLabel}>Stimulus</h3>
                <p className={styles.stimulusText}>
                    {cluster.stimulus.phenomenon}
                </p>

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
            <div className={styles.itemsList}>
                {cluster.items.map((item) => (
                    <ItemCard
                        key={item.number}
                        item={item}
                        showSolution={showSolutions}
                    />
                ))}
            </div>

            {/* Actions */}
            <div className={styles.previewActions}>
                <button
                    onClick={onBack}
                    className={styles.btnSecondary}
                >
                    ← Back
                </button>
                <button
                    onClick={() => setShowSolutions(!showSolutions)}
                    className={styles.btnSecondary}
                >
                    {showSolutions ? "Hide" : "Show"} Solutions
                </button>
                <button
                    onClick={() => exportClusterText(generated)}
                    className={styles.btnSecondary}
                >
                    Export .txt
                </button>
                <button
                    onClick={() => exportClusterJSON(generated)}
                    className={styles.btnSecondary}
                >
                    Export .json
                </button>
                <button
                    onClick={() => exportClusterPDF(generated)}
                    className={styles.btnSecondary}
                >
                    Export .pdf
                </button>
                <button
                    onClick={() => exportClusterDOCX(generated)}
                    className={styles.btnSecondary}
                >
                    Export .docx
                </button>
                <button
                    onClick={onStartTaking}
                    className={styles.btnPrimary}
                >
                    Take This Cluster →
                </button>
            </div>
        </div>
    );
}

function ItemCard({
    item,
    showSolution,
}: {
    item: ClusterItem;
    showSolution: boolean;
}) {
    const isMC = item.type === "multiple-choice";

    return (
        <div className={styles.itemCard}>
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
                {item.referenceTableHint && (
                    <span className={styles.refHint}>
                        📋 {item.referenceTableHint}
                    </span>
                )}
            </div>

            <p className={styles.itemQuestion}>{item.question}</p>

            {isMC && item.options && (
                <div className={styles.mcOptions}>
                    {item.options.map((opt, i) => (
                        <div key={i} className={styles.mcOption}>
                            {opt}
                        </div>
                    ))}
                </div>
            )}

            {!isMC && item.responseFormat && (
                <div className={styles.crFormatHint}>
                    Response: {item.responseFormat}
                    {item.expectedLength === "extended" && " (extended)"}
                </div>
            )}

            {showSolution && (
                <div className={styles.solutionBlock}>
                    <div className={styles.solutionSection}>
                        <strong>Solution:</strong>
                        <p>{item.solution}</p>
                    </div>
                    <div className={styles.solutionSection}>
                        <strong>Why:</strong>
                        <p>{item.rationalization}</p>
                    </div>
                    <div className={styles.skillTag}>
                        Skill: {item.skillTested}
                    </div>
                </div>
            )}
        </div>
    );
}
