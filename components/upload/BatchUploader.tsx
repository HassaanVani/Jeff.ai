"use client";

import { useState, useCallback } from "react";
import styles from "./BatchUploader.module.css";

interface UploadedFile {
    id: string;
    file: File;
    preview?: string;
    progress: number;
    status: "pending" | "uploading" | "complete" | "error";
    error?: string;
}

interface BatchUploaderProps {
    onFilesReady: (files: UploadedFile[]) => void;
    maxFiles?: number;
    maxSizeMB?: number;
}

const ACCEPTED_TYPES = {
    "application/pdf": [".pdf"],
    "image/png": [".png"],
    "image/jpeg": [".jpg", ".jpeg"],
    "image/webp": [".webp"],
};

export default function BatchUploader({
    onFilesReady,
    maxFiles = 30,
    maxSizeMB = 20,
}: BatchUploaderProps) {
    const [files, setFiles] = useState<UploadedFile[]>([]);
    const [isDragActive, setIsDragActive] = useState(false);

    const processFiles = useCallback(
        async (newFiles: FileList | File[]) => {
            const fileArray = Array.from(newFiles);
            const maxSizeBytes = maxSizeMB * 1024 * 1024;

            const processedFiles: UploadedFile[] = await Promise.all(
                fileArray.slice(0, maxFiles - files.length).map(async (file) => {
                    const id = `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

                    // Validate file type
                    const isValidType = Object.keys(ACCEPTED_TYPES).includes(file.type);
                    if (!isValidType) {
                        return {
                            id,
                            file,
                            progress: 0,
                            status: "error" as const,
                            error: "Unsupported file type",
                        };
                    }

                    // Validate file size
                    if (file.size > maxSizeBytes) {
                        return {
                            id,
                            file,
                            progress: 0,
                            status: "error" as const,
                            error: `File exceeds ${maxSizeMB}MB limit`,
                        };
                    }

                    // Generate preview for images
                    let preview: string | undefined;
                    if (file.type.startsWith("image/")) {
                        preview = URL.createObjectURL(file);
                    }

                    return {
                        id,
                        file,
                        preview,
                        progress: 100,
                        status: "complete" as const,
                    };
                })
            );

            setFiles((prev) => {
                const updated = [...prev, ...processedFiles];
                onFilesReady(updated.filter((f) => f.status === "complete"));
                return updated;
            });
        },
        [files.length, maxFiles, maxSizeMB, onFilesReady]
    );

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            setIsDragActive(false);
            if (e.dataTransfer.files.length > 0) {
                processFiles(e.dataTransfer.files);
            }
        },
        [processFiles]
    );

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragActive(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragActive(false);
    }, []);

    const handleFileInput = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            if (e.target.files && e.target.files.length > 0) {
                processFiles(e.target.files);
            }
        },
        [processFiles]
    );

    const removeFile = useCallback(
        (id: string) => {
            setFiles((prev) => {
                const updated = prev.filter((f) => f.id !== id);
                onFilesReady(updated.filter((f) => f.status === "complete"));
                return updated;
            });
        },
        [onFilesReady]
    );

    const clearAll = useCallback(() => {
        setFiles([]);
        onFilesReady([]);
    }, [onFilesReady]);

    const validFiles = files.filter((f) => f.status === "complete");
    const errorFiles = files.filter((f) => f.status === "error");

    return (
        <div className={styles.container}>
            <div
                className={`${styles.dropzone} ${isDragActive ? styles.active : ""}`}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
            >
                <input
                    type="file"
                    id="file-input"
                    className={styles.fileInput}
                    multiple
                    accept={Object.values(ACCEPTED_TYPES).flat().join(",")}
                    onChange={handleFileInput}
                />
                <label htmlFor="file-input" className={styles.dropzoneLabel}>
                    <div className={styles.uploadIcon}>
                        <svg
                            width="48"
                            height="48"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                        >
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="17 8 12 3 7 8" />
                            <line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                    </div>
                    <span className={styles.dropzoneText}>
                        {isDragActive
                            ? "Drop files here..."
                            : "Drag & drop your materials here"}
                    </span>
                    <span className={styles.dropzoneSubtext}>
                        or click to browse • PDFs and images accepted
                    </span>
                    <span className={styles.limits}>
                        Up to {maxFiles} files, {maxSizeMB}MB each
                    </span>
                </label>
            </div>

            {files.length > 0 && (
                <div className={styles.fileList}>
                    <div className={styles.fileListHeader}>
                        <span className={styles.fileCount}>
                            {validFiles.length} file{validFiles.length !== 1 ? "s" : ""} ready
                            {errorFiles.length > 0 && (
                                <span className={styles.errorCount}>
                                    {" "}
                                    • {errorFiles.length} error{errorFiles.length !== 1 ? "s" : ""}
                                </span>
                            )}
                        </span>
                        <button onClick={clearAll} className={styles.clearButton}>
                            Clear all
                        </button>
                    </div>

                    <div className={styles.files}>
                        {files.map((file) => (
                            <div
                                key={file.id}
                                className={`${styles.fileItem} ${file.status === "error" ? styles.fileError : ""
                                    }`}
                            >
                                <div className={styles.filePreview}>
                                    {file.preview ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={file.preview} alt={file.file.name} />
                                    ) : (
                                        <div className={styles.pdfIcon}>
                                            <svg
                                                width="24"
                                                height="24"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.5"
                                            >
                                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                <polyline points="14 2 14 8 20 8" />
                                                <line x1="16" y1="13" x2="8" y2="13" />
                                                <line x1="16" y1="17" x2="8" y2="17" />
                                                <polyline points="10 9 9 9 8 9" />
                                            </svg>
                                        </div>
                                    )}
                                </div>
                                <div className={styles.fileInfo}>
                                    <span className={styles.fileName}>{file.file.name}</span>
                                    <span className={styles.fileSize}>
                                        {file.error || `${(file.file.size / 1024 / 1024).toFixed(2)} MB`}
                                    </span>
                                </div>
                                <button
                                    onClick={() => removeFile(file.id)}
                                    className={styles.removeButton}
                                    aria-label="Remove file"
                                >
                                    <svg
                                        width="16"
                                        height="16"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                    >
                                        <line x1="18" y1="6" x2="6" y2="18" />
                                        <line x1="6" y1="6" x2="18" y2="18" />
                                    </svg>
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export type { UploadedFile };
