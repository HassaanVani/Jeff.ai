import styles from "../page.module.css";
import { UploadedFile } from "../types";
import { formatMegabytes, MAX_TOTAL_FILE_BYTES, MAX_UPLOAD_FILES } from "@/lib/upload-limits";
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
  guidance: ExamGuidance;
  onDrop: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: (id: string) => void;
  onAnalyze: () => void;
  onQuickGenerate: () => void;
  onFastModeChange: (val: boolean) => void;
  onGuidanceChange: (guidance: ExamGuidance) => void;
}

export default function FileUpload({
  files, isDragActive, fastMode, guidance,
  onDrop, onDragOver, onDragLeave, onFileInput,
  onRemoveFile, onAnalyze, onQuickGenerate, onFastModeChange, onGuidanceChange,
}: FileUploadProps) {
  const updateGuidance = <K extends keyof ExamGuidance>(key: K, value: ExamGuidance[K]) => {
    onGuidanceChange({ ...guidance, [key]: value });
  };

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
          <span className={styles.dropPrimary}>Click to upload or drag files here</span>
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

          <section className={styles.additionalInfo} aria-labelledby="additional-info-title">
            <div className={styles.additionalInfoHeader}>
              <div>
                <h2 id="additional-info-title">Additional info</h2>
                <p>Tell JEFF what you already know about the exam.</p>
              </div>
              <span>Optional</span>
            </div>

            <div className={styles.guidanceFields}>
              <label className={styles.guidanceField}>
                <span>Exact number of questions</span>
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
              <span>
                <strong>Every question is multi-step</strong>
                <small>Require more than one reasoning or calculation step.</small>
              </span>
            </label>

            <label className={styles.guidanceField}>
              <span>Anything else JEFF should know?</span>
              <textarea
                rows={3}
                maxLength={1000}
                placeholder="Example: The professor always includes one conceptual question after each calculation."
                value={guidance.additionalInstructions ?? ""}
                onChange={(event) => updateGuidance("additionalInstructions", event.target.value || undefined)}
              />
            </label>
          </section>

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

          <div className={styles.actionRow}>
            <button onClick={onAnalyze} className={styles.secondaryBtn}>
              Analyze first
            </button>
            <button onClick={onQuickGenerate} className={styles.primaryBtn}>
              Generate exam
            </button>
          </div>
        </>
      )}

    </section>
  );
}
