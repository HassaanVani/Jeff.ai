import { GeneratedExam } from "./gemini/client";

const STORAGE_KEY = "jeff-exam-history";
const MAX_SAVED = 20;

export interface SavedExam {
  id: string;
  title: string;
  date: string;
  questionCount: number;
  totalPoints: number;
  timeLimit: string;
  exam: GeneratedExam;
  lastScore?: { correct: number; partial: number; total: number };
}

function getAll(): SavedExam[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persist(exams: SavedExam[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(exams));
}

export function saveExam(exam: GeneratedExam): string {
  const id = `exam-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const entry: SavedExam = {
    id,
    title: exam.title,
    date: new Date().toISOString(),
    questionCount: exam.questions.length,
    totalPoints: exam.totalPoints,
    timeLimit: exam.timeLimit,
    exam,
  };
  const all = [entry, ...getAll()].slice(0, MAX_SAVED);
  persist(all);
  return id;
}

export function getSavedExams(): SavedExam[] {
  return getAll();
}

export function loadExam(id: string): GeneratedExam | null {
  const entry = getAll().find((e) => e.id === id);
  return entry?.exam ?? null;
}

export function deleteExam(id: string) {
  persist(getAll().filter((e) => e.id !== id));
}

export function updateExamScore(id: string, correct: number, partial: number, total: number) {
  const all = getAll().map((e) =>
    e.id === id ? { ...e, lastScore: { correct, partial, total } } : e
  );
  persist(all);
}
