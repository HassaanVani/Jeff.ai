import { GeneratedExam } from "./gemini/client";
import { doc, setDoc, getDocs, collection, deleteDoc, updateDoc } from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";
import type { ExamBlueprint, GenerationTrace, MasteryTopic, PracticeAttempt } from "./jeff/types";
import { summarizeMastery } from "./jeff/adaptive";
import type { UserAnswer } from "@/app/types";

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
  blueprint?: ExamBlueprint;
  trace?: GenerationTrace;
  attempts?: PracticeAttempt[];
  mastery?: MasteryTopic[];
}

export interface SaveExamResult {
  id: string;
  savedTo: "cloud" | "device";
}

function storageKey(uid?: string | null): string {
  return uid && uid !== "local-dev-user" ? `${STORAGE_KEY}:${uid}` : STORAGE_KEY;
}

function getAll(uid?: string | null): SavedExam[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey(uid));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is SavedExam => {
      if (typeof value !== "object" || value === null) return false;
      const candidate = value as Partial<SavedExam>;
      return typeof candidate.id === "string" &&
        typeof candidate.title === "string" &&
        typeof candidate.date === "string" &&
        typeof candidate.exam === "object" && candidate.exam !== null &&
        Array.isArray(candidate.exam.questions);
    }).slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

function persist(exams: SavedExam[], uid?: string | null) {
  if (typeof window === "undefined") return;
  localStorage.setItem(storageKey(uid), JSON.stringify(exams));
}

function localExamStore(id: string, uid?: string | null): string | null | undefined {
  if (getAll(uid).some((entry) => entry.id === id)) return uid ?? null;
  if (uid && uid !== "local-dev-user" && getAll().some((entry) => entry.id === id)) return null;
  return undefined;
}

function localHistory(uid?: string | null): SavedExam[] {
  return uid && uid !== "local-dev-user" ? [...getAll(), ...getAll(uid)] : getAll(uid);
}

export async function saveExamWithStatus(
  exam: GeneratedExam,
  uid?: string | null,
  generation?: { blueprint?: ExamBlueprint; trace?: GenerationTrace }
): Promise<SaveExamResult> {
  const id = `exam-${crypto.randomUUID()}`;
  const entry: SavedExam = {
    id,
    title: exam.title,
    date: new Date().toISOString(),
    questionCount: exam.questions.length,
    totalPoints: exam.totalPoints,
    timeLimit: exam.timeLimit,
    exam,
    blueprint: generation?.blueprint,
    trace: generation?.trace,
    attempts: [],
    mastery: [],
  };

  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user") {
    try {
      await setDoc(doc(db, "users", uid, "exams", id), entry);
      return { id, savedTo: "cloud" };
    } catch (err) {
      console.error("Failed to save exam to Firestore:", err);
    }
  }
  const all = [entry, ...getAll(uid)].slice(0, MAX_SAVED);
  persist(all, uid);
  return { id, savedTo: "device" };
}

export async function saveExam(
  exam: GeneratedExam,
  uid?: string | null,
  generation?: { blueprint?: ExamBlueprint; trace?: GenerationTrace }
): Promise<string> {
  const result = await saveExamWithStatus(exam, uid, generation);
  return result.id;
}

export async function upsertPracticeAttempt(
  id: string,
  attemptId: string,
  exam: GeneratedExam,
  answers: UserAnswer[],
  uid?: string | null
): Promise<void> {
  const current = (await getSavedExams(uid)).find((entry) => entry.id === id);
  if (!current) return;
  const attempt: PracticeAttempt = {
    id: attemptId,
    examId: id,
    completedAt: new Date().toISOString(),
    questions: exam.questions.map((question) => {
      const answer = answers.find((entry) => entry.questionNum === question.number);
      return {
        questionNumber: question.number,
        topics: question.relatedTopics,
        correct: answer?.isCorrect,
        partial: answer?.isPartial,
        answered: Boolean(answer?.answer.trim()),
      };
    }),
  };
  const attempts = [...(current.attempts ?? []).filter((entry) => entry.id !== attemptId), attempt].slice(-20);
  const mastery = summarizeMastery(attempts);
  const localStore = localExamStore(id, uid);
  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user" && localStore === undefined) {
    await setDoc(doc(db, "users", uid, "exams", id), { attempts, mastery }, { merge: true });
    return;
  }
  persist(getAll(localStore).map((entry) => entry.id === id ? { ...entry, attempts, mastery } : entry), localStore);
}

export async function getSavedExams(uid?: string | null): Promise<SavedExam[]> {
  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user") {
    try {
      const querySnapshot = await getDocs(collection(db, "users", uid, "exams"));
      const list: SavedExam[] = [];
      querySnapshot.forEach((doc) => {
        list.push(doc.data() as SavedExam);
      });
      const byId = new Map(localHistory(uid).map((entry) => [entry.id, entry]));
      list.forEach((entry) => byId.set(entry.id, entry));
      return [...byId.values()].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    } catch (err) {
      console.error("Failed to fetch exams from Firestore:", err);
    }
  }
  return localHistory(uid);
}

export async function loadExam(id: string, uid?: string | null): Promise<GeneratedExam | null> {
  const list = await getSavedExams(uid);
  const entry = list.find((e) => e.id === id);
  return entry?.exam ?? null;
}

export async function deleteExam(id: string, uid?: string | null): Promise<void> {
  const localStore = localExamStore(id, uid);
  if (localStore !== undefined) {
    persist(getAll(localStore).filter((entry) => entry.id !== id), localStore);
  } else if (isFirebaseConfigured && db && uid && uid !== "local-dev-user") {
    try {
      await deleteDoc(doc(db, "users", uid, "exams", id));
    } catch (err) {
      console.error("Failed to delete exam from Firestore:", err);
    }
  } else {
    persist(getAll(uid).filter((e) => e.id !== id), uid);
  }
}

export async function updateExamScore(
  id: string,
  correct: number,
  partial: number,
  total: number,
  uid?: string | null
): Promise<void> {
  const localStore = localExamStore(id, uid);
  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user" && localStore === undefined) {
    try {
      const ref = doc(db, "users", uid, "exams", id);
      await updateDoc(ref, {
        lastScore: { correct, partial, total },
      });
    } catch (err) {
      console.error("Failed to update exam score in Firestore:", err);
    }
  } else {
    const all = getAll(localStore).map((e) =>
      e.id === id ? { ...e, lastScore: { correct, partial, total } } : e
    );
    persist(all, localStore);
  }
}

export async function migrateLocalExams(uid: string): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const local = [...getAll(), ...getAll(uid)];
  if (local.length === 0) return;

  console.log(`Migrating ${local.length} local exams to Firestore for user ${uid}...`);
  const failedIds = new Set<string>();
  for (const entry of local) {
    try {
      await setDoc(doc(db, "users", uid, "exams", entry.id), entry);
    } catch (err) {
      console.error("Migration error for exam", entry.id, err);
      failedIds.add(entry.id);
    }
  }
  
  if (typeof window !== "undefined") {
    persist(getAll().filter((entry) => failedIds.has(entry.id)));
    persist(getAll(uid).filter((entry) => failedIds.has(entry.id)), uid);
  }
}

export async function renameExam(id: string, newTitle: string, uid?: string | null): Promise<void> {
  const normalizedTitle = newTitle.trim().slice(0, 120);
  if (!normalizedTitle) return;
  const localStore = localExamStore(id, uid);
  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user" && localStore === undefined) {
    try {
      const ref = doc(db, "users", uid, "exams", id);
      await updateDoc(ref, {
        title: normalizedTitle,
        "exam.title": normalizedTitle
      });
    } catch (err) {
      console.error("Failed to rename exam in Firestore:", err);
    }
  } else {
    const all = getAll(localStore).map((e) =>
      e.id === id ? { ...e, title: normalizedTitle, exam: { ...e.exam, title: normalizedTitle } } : e
    );
    persist(all, localStore);
  }
}
