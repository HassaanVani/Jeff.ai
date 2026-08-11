import type { MasteryTopic, PracticeAttempt } from "./types";

export function summarizeMastery(attempts: PracticeAttempt[]): MasteryTopic[] {
  const totals = new Map<string, { attempts: number; earned: number; possible: number }>();
  for (const attempt of attempts) {
    for (const question of attempt.questions) {
      for (const topic of question.topics.length > 0 ? question.topics : ["Uncategorized"]) {
        const current = totals.get(topic) ?? { attempts: 0, earned: 0, possible: 0 };
        current.attempts += 1;
        current.possible += 1;
        current.earned += question.correct ? 1 : question.partial ? 0.5 : 0;
        totals.set(topic, current);
      }
    }
  }
  return [...totals.entries()]
    .map(([topic, total]) => ({ ...total, topic, mastery: total.possible ? total.earned / total.possible : 0 }))
    .sort((a, b) => a.mastery - b.mastery || b.attempts - a.attempts);
}
