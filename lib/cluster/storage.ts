import type { GeneratedCluster } from "./types";

// ---------------------------------------------------------------------------
//  LocalStorage persistence for generated clusters
//  Each cluster is a permanent artifact — always cached, always exportable
// ---------------------------------------------------------------------------

const STORAGE_KEY = "jeff_clusters";

export interface SavedCluster {
    id: string;
    title: string;
    topics: string[];
    totalPoints: number;
    itemCount: number;
    difficulty: string;
    createdAt: string;
    data: GeneratedCluster;
}

/**
 * Save a generated cluster to localStorage.
 */
export function saveCluster(generated: GeneratedCluster): string {
    const saved = getSavedClusters();
    const id = `cluster-${Date.now()}`;

    const entry: SavedCluster = {
        id,
        title: generated.cluster.stimulus.title,
        topics: generated.cluster.stimulus.physicsTopics,
        totalPoints: generated.cluster.totalPoints,
        itemCount: generated.cluster.items.length,
        difficulty: generated.cluster.difficultyLevel,
        createdAt: new Date().toISOString(),
        data: generated,
    };

    saved.unshift(entry); // newest first

    if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    }

    return id;
}

/**
 * Get all saved clusters (metadata only for listing).
 */
export function getSavedClusters(): SavedCluster[] {
    if (typeof window === "undefined") return [];
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

/**
 * Load a specific cluster by ID.
 */
export function loadCluster(id: string): GeneratedCluster | null {
    const saved = getSavedClusters();
    const entry = saved.find((s) => s.id === id);
    return entry?.data ?? null;
}

/**
 * Delete a cluster by ID.
 */
export function deleteCluster(id: string): void {
    const saved = getSavedClusters().filter((s) => s.id !== id);
    if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    }
}

/**
 * Export a cluster as a JSON file download.
 */
export function exportClusterJSON(generated: GeneratedCluster): void {
    const blob = new Blob([JSON.stringify(generated, null, 2)], {
        type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cluster-${generated.cluster.stimulus.title.toLowerCase().replace(/\s+/g, "-")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Export a cluster as a formatted text file.
 */
export function exportClusterText(generated: GeneratedCluster): void {
    const { cluster } = generated;
    const lines: string[] = [];

    lines.push(`CLUSTER QUESTION: ${cluster.stimulus.title}`);
    lines.push(`Topics: ${cluster.stimulus.physicsTopics.join(", ")}`);
    lines.push(`Total Points: ${cluster.totalPoints}`);
    lines.push(`Estimated Time: ${cluster.estimatedTime}`);
    lines.push(`Difficulty: ${cluster.difficultyLevel}`);
    lines.push("");
    lines.push("═".repeat(60));
    lines.push("STIMULUS");
    lines.push("═".repeat(60));
    lines.push("");
    lines.push(cluster.stimulus.phenomenon);
    lines.push("");

    for (const data of cluster.stimulus.dataElements) {
        lines.push(`[${data.type.toUpperCase()}] ${data.label}`);
        lines.push(data.content);
        lines.push("");
    }

    lines.push("═".repeat(60));
    lines.push("QUESTIONS");
    lines.push("═".repeat(60));

    for (const item of cluster.items) {
        lines.push("");
        const typeTag = item.type === "multiple-choice" ? "[MC]" : "[CR]";
        lines.push(
            `${item.number}. ${typeTag} (${item.points} pt${item.points > 1 ? "s" : ""}) ${item.question}`
        );

        if (item.options) {
            for (const opt of item.options) {
                lines.push(`   ${opt}`);
            }
        }

        if (item.responseFormat) {
            lines.push(`   Response format: ${item.responseFormat}`);
        }
    }

    lines.push("");
    lines.push("═".repeat(60));
    lines.push("ANSWER KEY");
    lines.push("═".repeat(60));

    for (const item of cluster.items) {
        lines.push("");
        lines.push(`${item.number}. SOLUTION: ${item.solution}`);
        lines.push(`   EXPLANATION: ${item.rationalization}`);
    }

    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cluster-${cluster.stimulus.title.toLowerCase().replace(/\s+/g, "-")}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Export a cluster as a formatted PDF.
 */
export function exportClusterPDF(generated: GeneratedCluster): void {
    // Dynamic import keeps jsPDF off the critical path
    import("jspdf").then(({ default: jsPDF }) => {
        const { cluster } = generated;
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const margin = 20;
        const maxWidth = pageWidth - margin * 2;
        let y = margin;

        const checkPageBreak = (needed: number) => {
            if (y + needed > pageHeight - margin) {
                doc.addPage();
                y = margin;
            }
        };

        const addText = (
            text: string,
            fontSize: number,
            bold = false,
            indent = 0
        ) => {
            const cleaned = cleanTextForPDF(text);
            doc.setFontSize(fontSize);
            doc.setFont("helvetica", bold ? "bold" : "normal");
            const lines = doc.splitTextToSize(cleaned, maxWidth - indent);
            const lineHeight = fontSize * 0.5;
            lines.forEach((line: string) => {
                checkPageBreak(lineHeight + 2);
                doc.text(line, margin + indent, y);
                y += lineHeight;
            });
            y += 3;
        };

        // ── Title & meta ──
        doc.setFontSize(18);
        doc.setFont("helvetica", "bold");
        doc.text(cleanTextForPDF(cluster.stimulus.title), margin, y);
        y += 10;

        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(100);
        doc.text(
            `Topics: ${cluster.stimulus.physicsTopics.join(", ")}  |  ${cluster.totalPoints} pts  |  ${cluster.estimatedTime}  |  ${cluster.difficultyLevel}`,
            margin,
            y
        );
        y += 10;
        doc.setTextColor(0);

        // ── Stimulus ──
        doc.setDrawColor(108, 140, 255);
        doc.setLineWidth(0.8);
        doc.line(margin, y, margin, y + 4);
        doc.setLineWidth(0.2);
        doc.setDrawColor(180);

        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(108, 140, 255);
        doc.text("STIMULUS", margin + 4, y + 3);
        y += 10;
        doc.setTextColor(0);

        addText(cluster.stimulus.phenomenon, 11);
        y += 2;

        // Data elements
        for (const data of cluster.stimulus.dataElements) {
            checkPageBreak(20);
            doc.setFontSize(9);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(100);
            doc.text(
                `[${data.type.toUpperCase()}] ${cleanTextForPDF(data.label)}`,
                margin,
                y
            );
            y += 5;
            doc.setTextColor(0);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);

            const dataLines = doc.splitTextToSize(
                cleanTextForPDF(data.content),
                maxWidth
            );
            dataLines.forEach((line: string) => {
                checkPageBreak(6);
                doc.text(line, margin, y);
                y += 5;
            });
            y += 4;
        }

        // Divider
        doc.setDrawColor(180);
        doc.line(margin, y, pageWidth - margin, y);
        y += 10;

        // ── Items ──
        for (const item of cluster.items) {
            checkPageBreak(35);
            const isMC = item.type === "multiple-choice";
            const tag = isMC ? "MC" : "CR";

            // Number + type badge + points
            doc.setFontSize(11);
            doc.setFont("helvetica", "bold");
            doc.text(`${item.number}.`, margin, y);

            doc.setFontSize(8);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(100);
            doc.text(`[${tag}] (${item.points} pt${item.points > 1 ? "s" : ""})`, margin + 10, y);
            doc.setTextColor(0);
            y += 6;

            // Question text
            addText(item.question, 11, false, 0);

            // MC options
            if (isMC && item.options) {
                y += 1;
                for (const opt of item.options) {
                    checkPageBreak(7);
                    addText(opt, 10, false, 8);
                }
            }

            // CR: blank answer lines
            if (!isMC) {
                if (item.responseFormat) {
                    doc.setFontSize(8);
                    doc.setTextColor(120);
                    doc.text(
                        `Response: ${item.responseFormat}${item.expectedLength === "extended" ? " (extended)" : ""}`,
                        margin,
                        y
                    );
                    doc.setTextColor(0);
                    y += 5;
                }

                const blankLines = item.expectedLength === "extended" ? 6 : 4;
                doc.setDrawColor(200);
                for (let i = 0; i < blankLines; i++) {
                    checkPageBreak(9);
                    doc.line(margin, y, pageWidth - margin, y);
                    y += 9;
                }
            }

            y += 8;
        }

        // ── Answer Key (new page) ──
        doc.addPage();
        y = margin;

        doc.setFontSize(16);
        doc.setFont("helvetica", "bold");
        doc.text("ANSWER KEY", margin, y);
        y += 10;

        doc.setDrawColor(180);
        doc.line(margin, y, pageWidth - margin, y);
        y += 8;

        for (const item of cluster.items) {
            checkPageBreak(30);

            doc.setFontSize(11);
            doc.setFont("helvetica", "bold");
            doc.text(`${item.number}.`, margin, y);
            y += 5;

            doc.setFont("helvetica", "normal");
            addText(item.solution, 10, false, 0);

            doc.setFontSize(9);
            doc.setTextColor(80);
            addText(item.rationalization, 9, false, 0);
            doc.setTextColor(0);

            y += 4;
        }

        const filename = cluster.stimulus.title
            .replace(/[^a-zA-Z0-9 ]/g, "")
            .replace(/\s+/g, "_");
        doc.save(`cluster-${filename}.pdf`);
    });
}

// ---------------------------------------------------------------------------
//  Text cleaning for PDF — jsPDF's Helvetica doesn't support Unicode
// ---------------------------------------------------------------------------

function cleanTextForPDF(text: string): string {
    return text
        // Unicode math
        .replace(/[×]/g, "x")
        .replace(/[÷]/g, "/")
        .replace(/[±]/g, "+/-")
        .replace(/[·•]/g, "*")
        .replace(/[−–—]/g, "-")
        .replace(/[√]/g, "sqrt")
        .replace(/[°]/g, " deg")
        // Unicode Greek (common in physics)
        .replace(/[μµ]/g, "mu")
        .replace(/[π]/g, "pi")
        .replace(/[θϑ]/g, "theta")
        .replace(/[α]/g, "alpha")
        .replace(/[β]/g, "beta")
        .replace(/[γ]/g, "gamma")
        .replace(/[Δ]/g, "Delta")
        .replace(/[δ]/g, "delta")
        .replace(/[λ]/g, "lambda")
        .replace(/[Ω]/g, "Omega")
        .replace(/[ω]/g, "omega")
        .replace(/[σ]/g, "sigma")
        .replace(/[Σ]/g, "Sigma")
        .replace(/[τ]/g, "tau")
        .replace(/[φϕ]/g, "phi")
        // Arrows
        .replace(/[→]/g, "->")
        .replace(/[←]/g, "<-")
        .replace(/[↑]/g, "^")
        .replace(/[↓]/g, "v")
        // Subscripts/superscripts (Unicode)
        .replace(/[₀]/g, "_0").replace(/[₁]/g, "_1").replace(/[₂]/g, "_2")
        .replace(/[₃]/g, "_3").replace(/[₄]/g, "_4")
        .replace(/[²]/g, "^2").replace(/[³]/g, "^3")
        // Quotes
        .replace(/['']/g, "'")
        .replace(/[""]/g, '"')
        .replace(/[…]/g, "...")
        // Strip remaining non-ASCII
        .replace(/[^\x00-\x7F]/g, "")
        .trim();
}

/**
 * Export a cluster as a Word .docx file.
 */
export async function exportClusterDOCX(generated: GeneratedCluster): Promise<void> {
    const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, HeadingLevel, AlignmentType } = await import("docx");
    const { cluster } = generated;

    const children: (typeof Paragraph.prototype)[] = [];

    // ── Title ──
    children.push(
        new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: cluster.stimulus.title, bold: true })],
        })
    );

    // ── Meta line ──
    children.push(
        new Paragraph({
            spacing: { after: 200 },
            children: [
                new TextRun({
                    text: `Topics: ${cluster.stimulus.physicsTopics.join(", ")}  |  ${cluster.totalPoints} pts  |  ${cluster.estimatedTime}  |  ${cluster.difficultyLevel}`,
                    size: 20,
                    color: "666666",
                }),
            ],
        })
    );

    // ── STIMULUS header ──
    children.push(
        new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 300 },
            children: [new TextRun({ text: "STIMULUS", color: "6C8CFF" })],
            border: {
                left: { style: BorderStyle.SINGLE, size: 6, color: "6C8CFF", space: 8 },
            },
        })
    );

    // Phenomenon text — split by newlines for paragraphs
    for (const para of cluster.stimulus.phenomenon.split("\n").filter(Boolean)) {
        children.push(
            new Paragraph({
                spacing: { after: 120 },
                children: [new TextRun({ text: para, size: 22 })],
            })
        );
    }

    // ── Data elements ──
    for (const data of cluster.stimulus.dataElements) {
        children.push(
            new Paragraph({
                spacing: { before: 200 },
                children: [
                    new TextRun({ text: `[${data.type.toUpperCase()}] `, bold: true, size: 18, color: "888888" }),
                    new TextRun({ text: data.label, bold: true, size: 20 }),
                ],
            })
        );

        // If it's a table, try to render as a Word table
        if (data.type === "table" && data.content.includes("|")) {
            const rows = data.content.split("\n").filter((r) => r.trim());
            const tableRows = rows.map((row, rowIdx) => {
                const cells = row.split("|").map((c) => c.trim()).filter(Boolean);
                return new TableRow({
                    children: cells.map(
                        (cell) =>
                            new TableCell({
                                children: [
                                    new Paragraph({
                                        children: [
                                            new TextRun({
                                                text: cell,
                                                bold: rowIdx === 0,
                                                size: 18,
                                                font: "Consolas",
                                            }),
                                        ],
                                    }),
                                ],
                                width: { size: Math.floor(100 / cells.length), type: WidthType.PERCENTAGE },
                            })
                    ),
                });
            });

            if (tableRows.length > 0) {
                children.push(
                    new Table({
                        rows: tableRows,
                        width: { size: 100, type: WidthType.PERCENTAGE },
                    }) as unknown as typeof Paragraph.prototype
                );
            }
        } else {
            // Non-table data — render as monospace block
            for (const line of data.content.split("\n")) {
                children.push(
                    new Paragraph({
                        children: [
                            new TextRun({ text: line, size: 18, font: "Consolas", color: "555555" }),
                        ],
                    })
                );
            }
        }
    }

    // ── Divider ──
    children.push(
        new Paragraph({
            spacing: { before: 300, after: 200 },
            border: {
                bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            },
            children: [],
        })
    );

    // ── Items ──
    children.push(
        new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: "QUESTIONS" })],
        })
    );

    for (const item of cluster.items) {
        const isMC = item.type === "multiple-choice";
        const tag = isMC ? "MC" : "CR";

        // Item header
        children.push(
            new Paragraph({
                spacing: { before: 240 },
                children: [
                    new TextRun({ text: `${item.number}. `, bold: true, size: 22 }),
                    new TextRun({ text: `[${tag}] `, size: 18, color: isMC ? "6C8CFF" : "FB923C" }),
                    new TextRun({ text: `(${item.points} pt${item.points > 1 ? "s" : ""})`, size: 18, color: "888888" }),
                ],
            })
        );

        // Question text
        children.push(
            new Paragraph({
                spacing: { after: 100 },
                indent: { left: 360 },
                children: [new TextRun({ text: item.question, size: 22 })],
            })
        );

        // MC options
        if (isMC && item.options) {
            for (const opt of item.options) {
                children.push(
                    new Paragraph({
                        indent: { left: 720 },
                        spacing: { after: 40 },
                        children: [new TextRun({ text: opt, size: 20 })],
                    })
                );
            }
        }

        // CR answer space
        if (!isMC) {
            if (item.responseFormat) {
                children.push(
                    new Paragraph({
                        indent: { left: 360 },
                        children: [
                            new TextRun({
                                text: `Response format: ${item.responseFormat}${item.expectedLength === "extended" ? " (extended)" : ""}`,
                                size: 16,
                                color: "999999",
                                italics: true,
                            }),
                        ],
                    })
                );
            }
            // Blank lines for student answer
            const lines = item.expectedLength === "extended" ? 6 : 4;
            for (let i = 0; i < lines; i++) {
                children.push(
                    new Paragraph({
                        spacing: { after: 80 },
                        indent: { left: 360 },
                        border: {
                            bottom: { style: BorderStyle.SINGLE, size: 1, color: "DDDDDD" },
                        },
                        children: [new TextRun({ text: " ", size: 22 })],
                    })
                );
            }
        }
    }

    // ── Answer Key (page break) ──
    children.push(
        new Paragraph({
            pageBreakBefore: true,
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: "ANSWER KEY", bold: true })],
        })
    );

    children.push(
        new Paragraph({
            spacing: { after: 200 },
            border: {
                bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            },
            children: [],
        })
    );

    for (const item of cluster.items) {
        children.push(
            new Paragraph({
                spacing: { before: 200 },
                children: [
                    new TextRun({ text: `${item.number}. `, bold: true, size: 22 }),
                    new TextRun({ text: "Solution: ", bold: true, size: 20, color: "6C8CFF" }),
                ],
            })
        );

        children.push(
            new Paragraph({
                indent: { left: 360 },
                spacing: { after: 60 },
                children: [new TextRun({ text: item.solution, size: 20 })],
            })
        );

        children.push(
            new Paragraph({
                indent: { left: 360 },
                spacing: { after: 120 },
                children: [
                    new TextRun({ text: "Explanation: ", bold: true, size: 18, color: "888888" }),
                    new TextRun({ text: item.rationalization, size: 18, color: "555555" }),
                ],
            })
        );
    }

    const doc = new Document({
        sections: [{ children }],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const filename = cluster.stimulus.title
        .replace(/[^a-zA-Z0-9 ]/g, "")
        .replace(/\s+/g, "_");
    a.download = `cluster-${filename}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

