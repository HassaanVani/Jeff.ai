"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import styles from "./page.module.css";
import type {
    GeneratedCluster,
    ClusterGenerateOptions,
    PhysicsTopic,
} from "@/lib/cluster/types";
import { PHYSICS_TOPICS, REFERENCE_TABLE_EQUATIONS } from "@/lib/cluster/types";
import {
    saveCluster,
    getSavedClusters,
    loadCluster,
    deleteCluster,
    type SavedCluster,
} from "@/lib/cluster/storage";
import ClusterPreview from "./components/ClusterPreview";
import ClusterTaker from "./components/ClusterTaker";

type ClusterAppState = "home" | "generating" | "preview" | "taking";

export default function Home() {
    const [state, setState] = useState<ClusterAppState>("home");
    const [generated, setGenerated] = useState<GeneratedCluster | null>(null);
    const [savedClusters, setSavedClusters] = useState<SavedCluster[]>([]);
    const [error, setError] = useState<string | null>(null);

    // Generation options
    const [selectedTopics, setSelectedTopics] = useState<PhysicsTopic[]>([]);
    const [difficulty, setDifficulty] = useState<"standard" | "challenging">(
        "standard"
    );
    const [equationFirst, setEquationFirst] = useState(false);
    const [selectedEquation, setSelectedEquation] = useState("");

    // Load saved clusters on mount
    useEffect(() => {
        setSavedClusters(getSavedClusters());
    }, []);

    const toggleTopic = (topic: PhysicsTopic) => {
        setSelectedTopics((prev) =>
            prev.includes(topic)
                ? prev.filter((t) => t !== topic)
                : [...prev, topic]
        );
    };

    const handleGenerate = useCallback(
        async (lucky: boolean = false) => {
            setState("generating");
            setError(null);

            const options: ClusterGenerateOptions = {
                topics: lucky ? [] : selectedTopics.length > 0 ? selectedTopics : undefined,
                difficulty,
                itemCount: 6,
                equationFirst,
                sourceEquation: equationFirst && selectedEquation
                    ? selectedEquation
                    : undefined,
            };

            try {
                const response = await fetch("/api/cluster", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(options),
                });
                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.error || "Generation failed");
                }

                const result: GeneratedCluster = {
                    cluster: data.cluster,
                    metadata: data.metadata,
                };

                setGenerated(result);
                saveCluster(result);
                setSavedClusters(getSavedClusters());
                setState("preview");
            } catch (err) {
                setError(
                    err instanceof Error ? err.message : "Something went wrong"
                );
                setState("home");
            }
        },
        [selectedTopics, difficulty, equationFirst, selectedEquation]
    );

    const handleLoadCluster = (id: string) => {
        const loaded = loadCluster(id);
        if (!loaded) return;
        setGenerated(loaded);
        setState("preview");
    };

    const handleDeleteCluster = (id: string) => {
        if (!window.confirm("Delete this cluster?")) return;
        deleteCluster(id);
        setSavedClusters(getSavedClusters());
    };

    return (
        <div className={styles.app}>
            <header className={styles.header}>
                <button
                    className={styles.brand}
                    onClick={() => setState("home")}
                >
                    <Image
                        src="/JEFF_transparent-removebg-preview.png"
                        alt="JEFF"
                        width={28}
                        height={28}
                    />
                    <span>JEFF</span>
                    <span className={styles.headerSub}>Cluster Generator</span>
                </button>
            </header>

            {error && (
                <div className={styles.errorBar}>
                    <span>{error}</span>
                    <button onClick={() => setError(null)}>Dismiss</button>
                </div>
            )}

            <main className={styles.main}>
                {/* ─── HOME ─── */}
                {state === "home" && (
                    <div className={styles.clusterHome}>
                        <div className={styles.generatorPanel}>
                            <h2 className={styles.panelTitle}>
                                Generate a Cluster Question
                            </h2>
                            <p className={styles.panelDesc}>
                                NYS Regents Physics — Phenomenon-based cluster
                                with 5-7 interconnected items (MC + CR)
                            </p>

                            {/* Topic selector */}
                            <div className={styles.optionGroup}>
                                <label className={styles.optionLabel}>
                                    Topics{" "}
                                    <span className={styles.optionHint}>
                                        (optional — leave empty for random)
                                    </span>
                                </label>
                                <div className={styles.topicGrid}>
                                    {PHYSICS_TOPICS.map((topic) => (
                                        <button
                                            key={topic}
                                            className={`${styles.topicChip} ${
                                                selectedTopics.includes(topic)
                                                    ? styles.topicChipActive
                                                    : ""
                                            }`}
                                            onClick={() => toggleTopic(topic)}
                                        >
                                            {topic}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Difficulty */}
                            <div className={styles.optionGroup}>
                                <label className={styles.optionLabel}>
                                    Difficulty
                                </label>
                                <div className={styles.toggleRow}>
                                    <button
                                        className={`${styles.toggleBtn} ${
                                            difficulty === "standard"
                                                ? styles.toggleActive
                                                : ""
                                        }`}
                                        onClick={() =>
                                            setDifficulty("standard")
                                        }
                                    >
                                        Standard
                                    </button>
                                    <button
                                        className={`${styles.toggleBtn} ${
                                            difficulty === "challenging"
                                                ? styles.toggleActive
                                                : ""
                                        }`}
                                        onClick={() =>
                                            setDifficulty("challenging")
                                        }
                                    >
                                        Challenging
                                    </button>
                                </div>
                            </div>

                            {/* Equation-first mode */}
                            <div className={styles.optionGroup}>
                                <label className={styles.optionLabel}>
                                    <input
                                        type="checkbox"
                                        checked={equationFirst}
                                        onChange={(e) =>
                                            setEquationFirst(e.target.checked)
                                        }
                                    />{" "}
                                    Equation-First Mode{" "}
                                    <span className={styles.optionHint}>
                                        Start from a reference table equation
                                        and work backwards
                                    </span>
                                </label>
                                {equationFirst && (
                                    <select
                                        className={styles.eqSelect}
                                        value={selectedEquation}
                                        onChange={(e) =>
                                            setSelectedEquation(e.target.value)
                                        }
                                    >
                                        <option value="">
                                            Random equation
                                        </option>
                                        {REFERENCE_TABLE_EQUATIONS.map(
                                            (eq, i) => (
                                                <option
                                                    key={i}
                                                    value={`${eq.equation} (${eq.name} — ${eq.topic})`}
                                                >
                                                    {eq.equation} — {eq.name}
                                                </option>
                                            )
                                        )}
                                    </select>
                                )}
                            </div>

                            {/* Generate buttons */}
                            <div className={styles.generateRow}>
                                <button
                                    className={styles.btnPrimary}
                                    onClick={() => handleGenerate(false)}
                                >
                                    Generate Cluster
                                </button>
                                <button
                                    className={styles.btnLucky}
                                    onClick={() => handleGenerate(true)}
                                >
                                    🎲 I&apos;m Feeling Lucky
                                </button>
                            </div>
                        </div>

                        {/* Saved clusters */}
                        {savedClusters.length > 0 && (
                            <div className={styles.savedPanel}>
                                <h3 className={styles.savedTitle}>
                                    Saved Clusters
                                </h3>
                                <div className={styles.savedList}>
                                    {savedClusters.map((saved) => (
                                        <div
                                            key={saved.id}
                                            className={styles.savedCard}
                                        >
                                            <button
                                                className={
                                                    styles.savedCardBody
                                                }
                                                onClick={() =>
                                                    handleLoadCluster(saved.id)
                                                }
                                            >
                                                <strong>{saved.title}</strong>
                                                <span
                                                    className={
                                                        styles.savedMeta
                                                    }
                                                >
                                                    {saved.topics.join(", ")} ·{" "}
                                                    {saved.totalPoints} pts ·{" "}
                                                    {saved.itemCount} items ·{" "}
                                                    {saved.difficulty}
                                                </span>
                                                <span
                                                    className={
                                                        styles.savedDate
                                                    }
                                                >
                                                    {new Date(
                                                        saved.createdAt
                                                    ).toLocaleDateString()}
                                                </span>
                                            </button>
                                            <button
                                                className={styles.deleteBtn}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDeleteCluster(
                                                        saved.id
                                                    );
                                                }}
                                                title="Delete"
                                            >
                                                ×
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* ─── GENERATING ─── */}
                {state === "generating" && (
                    <div className={styles.generatingState}>
                        <div className={styles.spinner} />
                        <p className={styles.generatingText}>
                            Generating cluster question...
                        </p>
                        <p className={styles.generatingHint}>
                            Building phenomenon, designing items, validating
                            physics accuracy
                        </p>
                    </div>
                )}

                {/* ─── PREVIEW ─── */}
                {state === "preview" && generated && (
                    <ClusterPreview
                        generated={generated}
                        onStartTaking={() => setState("taking")}
                        onBack={() => setState("home")}
                    />
                )}

                {/* ─── TAKING ─── */}
                {state === "taking" && generated && (
                    <ClusterTaker
                        generated={generated}
                        onFinish={() => setState("preview")}
                    />
                )}
            </main>
        </div>
    );
}
