"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import styles from "./page.module.css";
import type {
    GeneratedCluster,
    ClusterGenerateOptions,
} from "@/lib/cluster/types";
import { NYS_STANDARDS, REFERENCE_TABLE_EQUATIONS } from "@/lib/cluster/types";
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
    const [selectedStandards, setSelectedStandards] = useState<string[]>([]);
    const [difficulty, setDifficulty] = useState<"standard" | "challenging">(
        "standard"
    );
    const [equationFirst, setEquationFirst] = useState(false);
    const [selectedEquation, setSelectedEquation] = useState("");
    const [theme, setTheme] = useState("");
    const [avoidTheme, setAvoidTheme] = useState("");

    // Load saved clusters on mount
    useEffect(() => {
        setSavedClusters(getSavedClusters());
    }, []);

    const toggleStandard = (code: string) => {
        setSelectedStandards((prev) =>
            prev.includes(code)
                ? prev.filter((c) => c !== code)
                : [...prev, code]
        );
    };

    const handleGenerate = useCallback(
        async (lucky: boolean = false) => {
            setState("generating");
            setError(null);

            const options: ClusterGenerateOptions = {
                topics: lucky ? [] : selectedStandards.length > 0 ? selectedStandards : undefined,
                difficulty,
                itemCount: 5,
                equationFirst,
                sourceEquation: equationFirst && selectedEquation
                    ? selectedEquation
                    : undefined,
                theme: theme.trim() || undefined,
                avoidTheme: avoidTheme.trim() || undefined,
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
        [selectedStandards, difficulty, equationFirst, selectedEquation, theme, avoidTheme]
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
                                with interconnected items (MC + CR)
                            </p>

                            {/* Standards selector */}
                            <div className={styles.optionGroup}>
                                <label className={styles.optionLabel}>
                                    NYS Standards{" "}
                                    <span className={styles.optionHint}>
                                        (optional — leave empty for random)
                                    </span>
                                </label>
                                <div className={styles.standardsGrid}>
                                    {NYS_STANDARDS.map((std) => (
                                        <button
                                            key={std.code}
                                            className={`${styles.standardChip} ${
                                                selectedStandards.includes(std.code)
                                                    ? styles.standardChipActive
                                                    : ""
                                            }`}
                                            onClick={() => toggleStandard(std.code)}
                                            title={std.description}
                                        >
                                            <span className={styles.standardCode}>{std.code}</span>
                                            <span className={styles.standardName}>{std.shortName}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Theme & Avoid */}
                            <div className={styles.optionGroupRow}>
                                <div className={styles.optionGroupHalf}>
                                    <label className={styles.optionLabel}>
                                        Theme{" "}
                                        <span className={styles.optionHint}>
                                            (e.g. &quot;planes&quot;)
                                        </span>
                                    </label>
                                    <input
                                        type="text"
                                        className={styles.themeInput}
                                        placeholder="Theme..."
                                        value={theme}
                                        onChange={(e) => setTheme(e.target.value)}
                                    />
                                </div>
                                <div className={styles.optionGroupHalf}>
                                    <label className={styles.optionLabel}>
                                        Try to avoid{" "}
                                        <span className={styles.optionHint}>
                                            (e.g. &quot;cars&quot;)
                                        </span>
                                    </label>
                                    <input
                                        type="text"
                                        className={styles.themeInput}
                                        placeholder="Avoid..."
                                        value={avoidTheme}
                                        onChange={(e) => setAvoidTheme(e.target.value)}
                                    />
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
