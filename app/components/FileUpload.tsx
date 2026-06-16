import styles from "../page.module.css";
import { UploadedFile } from "../types";
import { SavedExam } from "@/lib/storage";

interface FileUploadProps {
  files: UploadedFile[];
  isDragActive: boolean;
  savedExams: SavedExam[];
  fastMode: boolean;
  onDrop: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onFileInput: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveFile: (id: string) => void;
  onAnalyze: () => void;
  onQuickGenerate: () => void;
  onFastModeChange: (val: boolean) => void;
  onLoadExam: (id: string) => void;
  onDeleteExam: (id: string) => void;
  onPhysics2Generate: (mode: "spec" | "general") => void;
}

export default function FileUpload({
  files, isDragActive, savedExams, fastMode,
  onDrop, onDragOver, onDragLeave, onFileInput,
  onRemoveFile, onAnalyze, onQuickGenerate, onFastModeChange, onLoadExam, onDeleteExam,
  onPhysics2Generate,
}: FileUploadProps) {
  return (
    <section className={styles.uploadSection}>
      <h1 className={styles.title}>Drop your study materials</h1>
      <p className={styles.subtitle}>
        Past exams, notes, textbook pages — we analyze everything to predict your next test.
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
          <svg className={styles.uploadIcon} width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span className={styles.dropPrimary}>Click to upload or drag files</span>
          <span className={styles.dropSecondary}>PDF and images, up to 30 files</span>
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
                <button onClick={() => onRemoveFile(f.id)} className={styles.chipRemove}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          <div className={styles.fastModeToggle}>
            <label>
              <input 
                type="checkbox" 
                checked={fastMode} 
                onChange={(e) => onFastModeChange(e.target.checked)} 
              />
              Fast Mode (Extract text only, ignores diagrams/formatting)
            </label>
          </div>

          <div className={styles.actionRow}>
            <button onClick={onAnalyze} className={styles.secondaryBtn}>
              Analyze First
            </button>
            <button onClick={onQuickGenerate} className={styles.primaryBtn}>
              Generate Exam
            </button>
          </div>
        </>
      )}

      <div className={styles.specializedSection}>
        <h3 className={styles.specializedTitle}>Physics II Final Prep</h3>
        <p className={styles.specializedSubtitle}>
          Generate an 8-question practice final exam based on course files and real-world scenarios.
        </p>
        <div className={styles.specializedButtons}>
          <button
            onClick={() => onPhysics2Generate("spec")}
            className={styles.physicsSpecBtn}
          >
            Generate Speculated Final
          </button>
          <button
            onClick={() => onPhysics2Generate("general")}
            className={styles.physicsGeneralBtn}
          >
            Generate General Topics Final
          </button>
        </div>
      </div>

      {savedExams.length > 0 && (
        <div className={styles.historySection}>
          <h3 className={styles.historyTitle}>Previous Exams</h3>
          <div className={styles.historyList}>
            {savedExams.map((s) => (
              <div key={s.id} className={styles.historyItem}>
                <button
                  className={styles.historyLoad}
                  onClick={() => onLoadExam(s.id)}
                >
                  <span className={styles.historyName}>{s.title}</span>
                  <span className={styles.historyMeta}>
                    {s.questionCount} questions
                    {s.lastScore ? ` | ${s.lastScore.correct}${s.lastScore.partial > 0 ? `+${s.lastScore.partial}p` : ""}/${s.lastScore.total}` : ""}
                    {" | "}
                    {new Date(s.date).toLocaleDateString()}
                  </span>
                </button>
                <button
                  className={styles.historyDelete}
                  onClick={() => onDeleteExam(s.id)}
                  title="Delete"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
