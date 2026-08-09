import styles from "../page.module.css";
import { AnalysisResult } from "@/lib/gemini/client";
import {
  clampQuestionCount,
  MAX_QUESTION_COUNT,
  MIN_QUESTION_COUNT,
} from "@/lib/exam-guidance";

interface AnalysisViewProps {
  analysis: AnalysisResult;
  numQuestions: number;
  onNumQuestionsChange: (n: number) => void;
  onGenerate: () => void;
}

export default function AnalysisView({
  analysis, numQuestions, onNumQuestionsChange, onGenerate,
}: AnalysisViewProps) {
  return (
    <section className={styles.analysisSection}>
      <h2 className={styles.sectionTitle}>Analysis</h2>

      <div className={styles.cards}>
        <div className={styles.card}>
          <h3>Topics</h3>
          <div className={styles.topics}>
            {analysis.topics.slice(0, 5).map((t) => (
              <div key={t.topic} className={styles.topicRow}>
                <span className={styles.topicName} title={t.topic}>{t.topic}</span>
                <div className={styles.topicBar}>
                  <div className={styles.topicFill} style={{ width: `${t.percentage}%` }} />
                </div>
                <span className={styles.topicPct}>{t.percentage}%</span>
              </div>
            ))}
          </div>
        </div>

        <div className={styles.card}>
          <h3>Style</h3>
          <ul className={styles.infoList}>
            <li><span>Format</span><span>{analysis.questionStyle?.prefersSituational ? "Situational" : "Direct"}</span></li>
            <li><span>Difficulty</span><span>{analysis.difficultyLevel}</span></li>
          </ul>
          {analysis.styleObservations && analysis.styleObservations.length > 0 && (
            <ul className={styles.trapsList}>
              {analysis.styleObservations.slice(0, 3).map((obs: string) => (
                <li key={obs} title={obs}>{obs}</li>
              ))}
            </ul>
          )}
        </div>

        {analysis.questionStyle?.commonPatterns && analysis.questionStyle.commonPatterns.length > 0 && (
          <div className={styles.card}>
            <h3>Common Patterns</h3>
            <ul className={styles.trapsList}>
              {analysis.questionStyle.commonPatterns.slice(0, 3).map((p: string) => (
                <li key={p} title={p}>{p}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className={styles.generateRow}>
        <label className={styles.qLabel}>
          Questions:
          <input
            type="number"
            min={MIN_QUESTION_COUNT}
            max={MAX_QUESTION_COUNT}
            value={numQuestions}
            onChange={(e) => onNumQuestionsChange(clampQuestionCount(Number(e.target.value)))}
            className={styles.qInput}
          />
        </label>
        <button onClick={onGenerate} className={styles.primaryBtn}>
          Generate Exam
        </button>
      </div>
    </section>
  );
}
