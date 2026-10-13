import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GeneratedExam } from "./gemini/client";

const { setDocMock, getDocsMock } = vi.hoisted(() => ({
  setDocMock: vi.fn(),
  getDocsMock: vi.fn(),
}));

vi.mock("./firebase", () => ({ db: {}, isFirebaseConfigured: true }));
vi.mock("firebase/firestore", () => ({
  doc: (...parts: string[]) => parts.join("/"),
  collection: (...parts: string[]) => parts.join("/"),
  setDoc: setDocMock,
  getDocs: getDocsMock,
  deleteDoc: vi.fn(),
  updateDoc: vi.fn(),
}));

import { getSavedExams, saveExamWithStatus } from "./storage";

const exam = {
  title: "Practice exam",
  instructions: "Answer each question.",
  questions: [],
  totalPoints: 0,
  timeLimit: "60 minutes",
} satisfies GeneratedExam;

describe("exam save fallback", () => {
  let items: Map<string, string>;

  beforeEach(() => {
    items = new Map();
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    });
    setDocMock.mockReset().mockRejectedValue(new Error("offline"));
    getDocsMock.mockReset().mockResolvedValue({ forEach: () => {} });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps a cloud fallback visible in the same account's history", async () => {
    const result = await saveExamWithStatus(exam, "student-a");

    expect(result.savedTo).toBe("device");
    expect((await getSavedExams("student-a")).map((entry) => entry.id)).toContain(result.id);
    expect(await getSavedExams("student-b")).toEqual([]);
  });

  it("reports a save failure when both cloud and device storage fail", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => { throw new Error("storage full"); },
    });

    await expect(saveExamWithStatus(exam, "student-a")).rejects.toThrow("storage full");
  });
});
