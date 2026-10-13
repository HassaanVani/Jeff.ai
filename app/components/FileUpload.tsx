import styles from "../page.module.css";
import { UploadedFile } from "../types";
import { formatMegabytes, MAX_TOTAL_FILE_BYTES, MAX_UPLOAD_FILES } from "@/lib/upload-limits";
import { DOCUMENT_ROLES, type DocumentRole } from "@/lib/jeff/types";
import { documentRoleLabel } from "@/lib/jeff/document-role";
import {
  clampQuestionCount,
  MAX_QUESTION_COUNT,
  MIN_QUESTION_COUNT,
  type ExamGuidance,
  type TopicStructure,
} from "@/lib/exam-guidance";

interface FileUploadProps {
  files: UploadedFile[];
  isDragActive: boolean;
  fastMode: boolean;
  harderThanExpected: boolean;
  guidance: ExamGuidance;
  onDrop: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: (id: string) => void;
  onFileRoleChange: (id: string, role: DocumentRole) => void;
  onAnalyze: () => void;
  onQuickGenerate: () => void;
  onFastModeChange: (val: boolean) => void;
  onHarderThanExpectedChange: (val: boolean) => void;
  onGuidanceChange: (guidance: ExamGuidance) => void;
}

export default function FileUpload({
  files, isDragActive, fastMode, harderThanExpected, guidance,
  onDrop, onDragOver, onDragLeave, onFileInput,
  onRemoveFile, onFileRoleChange, onAnalyze, onQuickGenerate, onFastModeChange, onHarderThanExpectedChange, onGuidanceChange,
}: FileUploadProps) {
  const updateGuidance = <K extends keyof ExamGuidance>(key: K, value: ExamGuidance[K]) => {
    onGuidanceChange({ ...guidance, [key]: value });
  };

  const guidanceSummary = [
    guidance.exactQuestionCount !== undefined
      ? `${guidance.exactQuestionCount} ${guidance.exactQuestionCount === 1 ? "question" : "questions"}`
      : null,
    guidance.topicStructure === "one-topic-per-question"
      ? "One topic each"
      : guidance.topicStructure === "mixed-topics"
        ? "Mixed topics"
        : null,
    guidance.everyQuestionMultiStep ? "Multi-step" : null,
    guidance.additionalInstructions ? "Notes added" : null,
  ].filter(Boolean).join(" · ");

  return (
    <section className={styles.uploadSection}>
      <h1 className={styles.title}>Upload course materials</h1>
      <p className={styles.subtitle}>
        Past exams, lecture notes, syllabi, or textbook pages. JEFF analyzes patterns to generate practice tests that match your professor&apos;s style.
      </p>

      <div
        className={`${styles.dropzone} ${isDragActive ? styles.active : ""}`}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
      >
        <input
          type="file"
          id="file-input"
          className={styles.hiddenInput}
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.webp"
          onChange={onFileInput}
        />
        <label htmlFor="file-input" className={styles.dropLabel}>
          <svg className={styles.uploadIcon} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span className={styles.dropPrimary}>Choose files or drag them here</span>
          <span className={styles.dropSecondary}>
            PDF and images · up to {MAX_UPLOAD_FILES} files / {formatMegabytes(MAX_TOTAL_FILE_BYTES)} total
          </span>
        </label>
      </div>

      {files.length > 0 && (
        <>
          <div className={styles.fileChips}>
            {files.map((f) => (
              <div key={f.id} className={styles.chip}>
                {f.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.preview} alt="" className={styles.chipImg} />
                ) : (
                  <span className={styles.chipPdf}>PDF</span>
                )}
                <span className={styles.chipName}>
                  {f.file.name.length > 16 ? f.file.name.slice(0, 13) + "..." : f.file.name}
                </span>
                <select
                  className={styles.chipRole}
                  aria-label={`Document role for ${f.file.name}`}
                  value={f.role}
                  onChange={(event) => onFileRoleChange(f.id, event.target.value as DocumentRole)}
                >
                  {DOCUMENT_ROLES.map((role) => (
                    <option key={role} value={role}>{role === "auto" ? "Detect role" : documentRoleLabel(role)}</option>
                  ))}
                </select>
                <button
                  onClick={() => onRemoveFile(f.id)}
                  className={styles.chipRemove}
                  aria-label={`Remove ${f.file.name}`}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          <details className={styles.additionalInfo}>
            <summary className={styles.additionalInfoSummary}>
              <span>
                <strong>Customize exam</strong>
                <small>{guidanceSummary || "Optional settings"}</small>
              </span>
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </summary>

            <div className={styles.additionalInfoBody}>
              <div className={styles.guidanceFields}>
                <label className={styles.guidanceField}>
                  <span>Exact question count</span>
                  <input
                    type="number"
                    min={MIN_QUESTION_COUNT}
                    max={MAX_QUESTION_COUNT}
                    placeholder="Let JEFF infer"
                    value={guidance.exactQuestionCount ?? ""}
                    onChange={(event) => {
                      const value = event.target.value;
                      const parsed = Number(value);
                      updateGuidance(
                        "exactQuestionCount",
                        value === "" || !Number.isFinite(parsed)
                          ? undefined
                          : clampQuestionCount(parsed)
                      );
                    }}
                  />
                </label>

                <label className={styles.guidanceField}>
                  <span>Topic structure</span>
                  <select
                    value={guidance.topicStructure ?? ""}
                    onChange={(event) => updateGuidance(
                      "topicStructure",
                      (event.target.value || undefined) as TopicStructure | undefined
                    )}
                  >
                    <option value="">Let JEFF infer</option>
                    <option value="one-topic-per-question">One topic per question</option>
                    <option value="mixed-topics">Mixed-topic questions</option>
                  </select>
                </label>
              </div>

              <label className={styles.guidanceCheck}>
                <input
                  type="checkbox"
                  checked={guidance.everyQuestionMultiStep === true}
                  onChange={(event) => updateGuidance("everyQuestionMultiStep", event.target.checked || undefined)}
                />
                <span>Every question is multi-step</span>
              </label>

              <label className={styles.guidanceField}>
                <span>Other details</span>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Example: One conceptual question follows each calculation."
                  value={guidance.additionalInstructions ?? ""}
                  onChange={(event) => updateGuidance("additionalInstructions", event.target.value || undefined)}
                />
              </label>
            </div>
            <label className={styles.harderOption}>
              <input
                type="checkbox"
                checked={harderThanExpected}
                onChange={(event) => onHarderThanExpectedChange(event.target.checked)}
              />
              <span>
                <strong>Harder than expected</strong>
                <small>Push beyond the predicted difficulty, using only your course material.</small>
              </span>
            </label>

            <div className={styles.fastModeToggle}>
              <label>
                <input
                  type="checkbox"
                  checked={fastMode}
                  onChange={(e) => onFastModeChange(e.target.checked)}
                />
                Fast mode (text extraction only, skips diagrams)
              </label>
            </div>
          </details>

          <div className={styles.actionRow}>
            <button onClick={onQuickGenerate} className={styles.primaryBtn}>
              Generate exam
            </button>
            <button onClick={onAnalyze} className={styles.secondaryBtn}>
              Review exam plan first
            </button>
          </div>
          <p className={styles.actionHelp}>Review the topics and question plan before generating, or make an exam now.</p>
        </>
      )}

    </section>
  );
}
