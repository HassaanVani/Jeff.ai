"use client";

import styles from "./TopicChart.module.css";
import { TopicDistribution } from "@/lib/gemini/client";

interface TopicChartProps {
    topics: TopicDistribution[];
}

const COLORS = [
    "#f97316", // Orange 500
    "#fb923c", // Orange 400
    "#fdba74", // Orange 300
    "#ea580c", // Orange 600
    "#c2410c", // Orange 700
    "#fed7aa", // Orange 200
    "#ffedd5", // Orange 100
    "#9a3412", // Orange 800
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
