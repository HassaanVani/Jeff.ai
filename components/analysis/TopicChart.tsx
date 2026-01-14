"use client";

import styles from "./TopicChart.module.css";
import { TopicDistribution } from "@/lib/gemini/client";

interface TopicChartProps {
    topics: TopicDistribution[];
}

const COLORS = [
    "#6366f1", // Indigo
    "#8b5cf6", // Violet
    "#a855f7", // Purple
    "#d946ef", // Fuchsia
    "#ec4899", // Pink
    "#f43f5e", // Rose
    "#f97316", // Orange
    "#eab308", // Yellow
    "#22c55e", // Green
    "#14b8a6", // Teal
];

export default function TopicChart({ topics }: TopicChartProps) {
    const sortedTopics = [...topics].sort((a, b) => b.percentage - a.percentage);

    return (
        <div className={styles.container}>
            <h3 className={styles.title}>Topic Distribution</h3>

            <div className={styles.chart}>
                {sortedTopics.map((topic, idx) => (
                    <div key={topic.topic} className={styles.bar}>
                        <div className={styles.barLabel}>
                            <span className={styles.topicName}>{topic.topic}</span>
                            <span className={styles.percentage}>{topic.percentage}%</span>
                        </div>
                        <div className={styles.barTrack}>
                            <div
                                className={styles.barFill}
                                style={{
                                    width: `${topic.percentage}%`,
                                    backgroundColor: COLORS[idx % COLORS.length],
                                }}
                            />
                        </div>
                        {topic.subtopics.length > 0 && (
                            <div className={styles.subtopics}>
                                {topic.subtopics.map((sub) => (
                                    <span key={sub} className={styles.subtopic}>
                                        {sub}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}
