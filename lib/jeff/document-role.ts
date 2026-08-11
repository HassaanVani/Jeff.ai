import type { DocumentRole, ResolvedDocumentRole } from "./types";

const ROLE_PATTERNS: Array<[ResolvedDocumentRole, RegExp]> = [
  ["solutions", /(?:solution|answer[ _-]?key|soln)/i],
  ["syllabus", /syllab/i],
  ["review-sheet", /(?:review|study[ _-]?guide|formula[ _-]?sheet|equation[ _-]?sheet|summary)/i],
  ["practice-exam", /(?:practice|sample|mock).*(?:exam|test|final|midterm)|(?:exam|test).*(?:practice|sample|mock)/i],
  ["past-exam", /(?:exam|test|final|midterm|quiz)/i],
  ["assignment", /(?:problem[ _-]?set|pset|homework|assignment)/i],
  ["lecture-notes", /(?:lecture|notes|class[ _-]?notes)/i],
  ["textbook", /(?:textbook|chapter|reading)/i],
];

export function inferDocumentRole(name: string): ResolvedDocumentRole {
  return ROLE_PATTERNS.find(([, pattern]) => pattern.test(name))?.[0] ?? "other";
}

export function resolveDocumentRole(name: string, role: DocumentRole = "auto"): {
  role: ResolvedDocumentRole;
  roleSource: "student" | "inferred";
} {
  return role === "auto"
    ? { role: inferDocumentRole(name), roleSource: "inferred" }
    : { role, roleSource: "student" };
}

export function documentRoleLabel(role: DocumentRole): string {
  const labels: Record<DocumentRole, string> = {
    auto: "Let JEFF infer",
    "past-exam": "Past exam",
    "practice-exam": "Practice exam",
    solutions: "Solutions",
    "lecture-notes": "Lecture notes",
    "review-sheet": "Review sheet",
    syllabus: "Syllabus",
    assignment: "Assignment",
    textbook: "Textbook",
    other: "Other",
  };
  return labels[role];
}
