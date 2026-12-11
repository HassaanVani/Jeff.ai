import type { GeneratedExam } from "../gemini/client";
import type { ExamIssue } from "./types";

function words(value: string): string[] {
  return value.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

function grams(value: string, size = 8): string[] {
  const tokens = words(value);
  return Array.from({ length: Math.max(0, tokens.length - size + 1) }, (_, index) =>
    tokens.slice(index, index + size).join(" ")
  );
}

export function sourceOverlapRate(stem: string, sourceText: string, size = 8): number {
  return overlapRate(stem, new Set(grams(sourceText, size)), size);
}

function overlapRate(stem: string, source: ReadonlySet<string>, size = 8): number {
  const candidate = grams(stem, size);
  if (candidate.length === 0) return 0;
  return candidate.filter((gram) => source.has(gram)).length / candidate.length;
}

export function inspectOriginality(exam: GeneratedExam, sourceText: string): ExamIssue[] {
  if (!sourceText.trim()) return [];
  const source = new Set(grams(sourceText));
  return exam.questions.flatMap((question, index) => {
    const overlap = overlapRate(question.question, source);
    return overlap >= 0.35
      ? [{
          code: "SOURCE_STEM_OVERLAP",
          severity: "error" as const,
          path: `questions[${index}].question`,
          message: `Question ${question.number} has ${Math.round(overlap * 100)}% phrase overlap with uploaded sources.`,
          repairable: true,
        }]
      : [];
  });
}
