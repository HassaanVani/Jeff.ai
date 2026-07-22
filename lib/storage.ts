import { GeneratedExam } from "./gemini/client";
import { doc, setDoc, getDocs, collection, deleteDoc, updateDoc } from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";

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
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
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

function persist(exams: SavedExam[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(exams));
}

export async function saveExam(exam: GeneratedExam, uid?: string | null): Promise<string> {
  const id = `exam-${crypto.randomUUID()}`;
  const entry: SavedExam = {
    id,
    title: exam.title,
    date: new Date().toISOString(),
    questionCount: exam.questions.length,
    totalPoints: exam.totalPoints,
    timeLimit: exam.timeLimit,
    exam,
  };

  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user") {
    try {
      await setDoc(doc(db, "users", uid, "exams", id), entry);
      return id;
    } catch (err) {
      console.error("Failed to save exam to Firestore:", err);
    }
  }
  const all = [entry, ...getAll()].slice(0, MAX_SAVED);
  persist(all);
  return id;
}

export async function getSavedExams(uid?: string | null): Promise<SavedExam[]> {
  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user") {
    try {
      const querySnapshot = await getDocs(collection(db, "users", uid, "exams"));
      const list: SavedExam[] = [];
      querySnapshot.forEach((doc) => {
        list.push(doc.data() as SavedExam);
      });
      return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    } catch (err) {
      console.error("Failed to fetch exams from Firestore:", err);
    }
  }
  return getAll();
}

export async function loadExam(id: string, uid?: string | null): Promise<GeneratedExam | null> {
  const list = await getSavedExams(uid);
  const entry = list.find((e) => e.id === id);
  return entry?.exam ?? null;
}

export async function deleteExam(id: string, uid?: string | null): Promise<void> {
  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user") {
    try {
      await deleteDoc(doc(db, "users", uid, "exams", id));
    } catch (err) {
      console.error("Failed to delete exam from Firestore:", err);
    }
  } else {
    persist(getAll().filter((e) => e.id !== id));
  }
}

export async function updateExamScore(
  id: string,
  correct: number,
  partial: number,
  total: number,
  uid?: string | null
): Promise<void> {
  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user") {
    try {
      const ref = doc(db, "users", uid, "exams", id);
      await updateDoc(ref, {
        lastScore: { correct, partial, total },
      });
    } catch (err) {
      console.error("Failed to update exam score in Firestore:", err);
    }
  } else {
    const all = getAll().map((e) =>
      e.id === id ? { ...e, lastScore: { correct, partial, total } } : e
    );
    persist(all);
  }
}

export async function migrateLocalExams(uid: string): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  const local = getAll();
  if (local.length === 0) return;

  console.log(`Migrating ${local.length} local exams to Firestore for user ${uid}...`);
  let hasFailed = false;
  for (const entry of local) {
    try {
      await setDoc(doc(db, "users", uid, "exams", entry.id), entry);
    } catch (err) {
      console.error("Migration error for exam", entry.id, err);
      hasFailed = true;
    }
  }
  
  if (!hasFailed && typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export async function renameExam(id: string, newTitle: string, uid?: string | null): Promise<void> {
  const normalizedTitle = newTitle.trim().slice(0, 120);
  if (!normalizedTitle) return;
  if (isFirebaseConfigured && db && uid && uid !== "local-dev-user") {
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
    const all = getAll().map((e) =>
      e.id === id ? { ...e, title: normalizedTitle, exam: { ...e.exam, title: normalizedTitle } } : e
    );
    persist(all);
  }
}
