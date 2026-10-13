import styles from "../page.module.css";
import { AnalysisResult } from "@/lib/gemini/client";
import {
  clampQuestionCount,
  MAX_QUESTION_COUNT,
  MIN_QUESTION_COUNT,
} from "@/lib/exam-guidance";
import { normalizeBlueprint } from "@/lib/jeff/blueprint";
import type { BlueprintSlot } from "@/lib/jeff/types";

interface AnalysisViewProps {
  analysis: AnalysisResult;
  numQuestions: number;
  harderThanExpected: boolean;
  onHarderThanExpectedChange: (value: boolean) => void;
  onNumQuestionsChange: (n: number) => void;
  onAnalysisChange: (analysis: AnalysisResult) => void;
  onGenerate: () => void;
}

export default function AnalysisView({
  analysis, numQuestions, harderThanExpected, onHarderThanExpectedChange,
  onNumQuestionsChange, onAnalysisChange, onGenerate,
}: AnalysisViewProps) {
  const blueprint = analysis.blueprint ?? normalizeBlueprint(analysis, numQuestions);
  const updateBlueprint = (next: typeof blueprint) => {
    onAnalysisChange({ ...analysis, detectedQuestionCount: next.topLevelQuestionCount, blueprint: next });
  };
  const updateStructure = (field: "totalPoints" | "timeLimitMinutes", value: number) => {
    if (!Number.isFinite(value)) return;
    updateBlueprint(normalizeBlueprint({ ...analysis, blueprint }, blueprint.topLevelQuestionCount, {
      [field]: Math.max(1, Math.round(value)),
    }));
  };
  const updateSlot = (index: number, patch: Partial<BlueprintSlot>) => {
    updateBlueprint({
      ...blueprint,
      slots: blueprint.slots.map((slot, slotIndex) => slotIndex === index ? { ...slot, ...patch } : slot),
    });
  };
  const updateSlotAllocation = (index: number, field: "points" | "estimatedMinutes", value: number) => {
    if (!Number.isFinite(value)) return;
    const slots = blueprint.slots.map((slot, slotIndex) => slotIndex === index
      ? { ...slot, [field]: Math.max(1, Math.round(value)) }
      : slot);
    updateBlueprint({
      ...blueprint,
      slots,
      totalPoints: field === "points" ? slots.reduce((sum, slot) => sum + slot.points, 0) : blueprint.totalPoints,
      timeLimitMinutes: field === "estimatedMinutes"
        ? slots.reduce((sum, slot) => sum + slot.estimatedMinutes, 0)
        : blueprint.timeLimitMinutes,
    });
  };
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

      <div className={styles.blueprintCard}>
        <div className={styles.blueprintHeading}>
          <div>
            <h3>Predicted exam</h3>
            <p>Edit anything JEFF inferred before generation.</p>
          </div>
          <span className={styles.confidenceBadge}>{blueprint.confidence} confidence</span>
        </div>
        <div className={styles.blueprintTotals}>
          <label>
            <span>Questions</span>
            <input
              type="number"
              min={MIN_QUESTION_COUNT}
              max={MAX_QUESTION_COUNT}
              value={blueprint.topLevelQuestionCount}
              onChange={(event) => {
                const count = clampQuestionCount(Number(event.target.value));
                onNumQuestionsChange(count);
                updateBlueprint(normalizeBlueprint({ ...analysis, blueprint }, count));
              }}
            />
          </label>
          <label>
            <span>Points</span>
            <input type="number" min={1} max={1000} value={blueprint.totalPoints} onChange={(event) => updateStructure("totalPoints", Number(event.target.value))} />
          </label>
          <label>
            <span>Minutes</span>
            <input type="number" min={1} max={1440} value={blueprint.timeLimitMinutes} onChange={(event) => updateStructure("timeLimitMinutes", Number(event.target.value))} />
          </label>
        </div>
        <div className={styles.blueprintSlots}>
          {blueprint.slots.map((slot, index) => (
            <div className={styles.blueprintSlot} key={slot.number}>
              <span className={styles.blueprintNumber}>{slot.number}</span>
              <input
                aria-label={`Topics for question ${slot.number}`}
                value={slot.topics.join(", ")}
                onChange={(event) => updateSlot(index, { topics: event.target.value.split(",").map((topic) => topic.trim()).filter(Boolean) })}
              />
              <select aria-label={`Question type for question ${slot.number}`} value={slot.questionType} onChange={(event) => updateSlot(index, { questionType: event.target.value as BlueprintSlot["questionType"] })}>
                <option value="multiple-choice">Multiple choice</option>
                <option value="short-answer">Short answer</option>
                <option value="free-response">Free response</option>
                <option value="calculation">Calculation</option>
              </select>
              <input
                className={styles.blueprintAllocation}
                aria-label={`Points for question ${slot.number}`}
                type="number"
                min={1}
                value={slot.points}
                onChange={(event) => updateSlotAllocation(index, "points", Number(event.target.value))}
              />
              <input
                className={styles.blueprintAllocation}
                aria-label={`Minutes for question ${slot.number}`}
                type="number"
                min={1}
                value={slot.estimatedMinutes}
                onChange={(event) => updateSlotAllocation(index, "estimatedMinutes", Number(event.target.value))}
              />
            </div>
          ))}
        </div>
        {blueprint.uncertainties.length > 0 && (
          <p className={styles.blueprintUncertainty}>{blueprint.uncertainties[0]}</p>
        )}
      </div>

      <div className={styles.generateRow}>
        <label className={styles.harderOption}>
          <input
            type="checkbox"
            checked={harderThanExpected}
            onChange={(event) => onHarderThanExpectedChange(event.target.checked)}
          />
          <span>
            <strong>Harder than expected</strong>
            <small>Go beyond this prediction without adding off-course topics.</small>
          </span>
        </label>
        <button onClick={onGenerate} className={styles.primaryBtn}>
          Generate Exam
        </button>
      </div>
    </section>
  );
}
