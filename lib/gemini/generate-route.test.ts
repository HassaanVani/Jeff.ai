import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/generate/route";
import { analyzeDocuments, generateExam, processFiles } from "@/lib/gemini/client";

vi.mock("@/lib/gemini/client", () => ({
  analyzeDocuments: vi.fn(),
  generateExam: vi.fn(),
  processFiles: vi.fn(),
}));
vi.mock("@/lib/auth-verify", () => ({
  verifyAuthToken: vi.fn(async () => ({ uid: "test-user", isLocalDevelopment: true })),
}));
vi.mock("@/lib/firebase-admin", () => ({ getAdminDb: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("reserves time for Quick Generate and still drafts after analysis hits quota", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now);
  const parts = [{ text: "Uploaded course content" }];
  vi.mocked(processFiles).mockResolvedValue({ parts, extractedText: "Course content" });
  vi.mocked(analyzeDocuments).mockRejectedValue(new Error("Gemini API 429: daily quota"));
  vi.mocked(generateExam).mockResolvedValue({ exam: { title: "Practice" } } as Awaited<ReturnType<typeof generateExam>>);

  const response = await POST(new NextRequest("http://localhost/api/generate", {
    method: "POST",
    body: JSON.stringify({
      files: [{ name: "test.pdf", mimeType: "application/pdf", base64: "JVBERi0=" }],
      skipAnalysis: true,
      fastMode: true,
    }),
  }));

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ success: true, exam: { title: "Practice" } });
  expect(vi.mocked(analyzeDocuments).mock.calls[0]).toEqual([
    parts, undefined, {}, undefined, now + 35_000,
  ]);
  expect(vi.mocked(generateExam).mock.calls[0][1].topics[0].topic).toBe("Course material");
  expect(vi.mocked(generateExam).mock.calls[0][6]).toBe(now + 240_000);
});
