export const ACCEPTED_FILE_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export const MAX_UPLOAD_FILES = 10;
export const MAX_FILE_BYTES = 18 * 1024 * 1024;
export const MAX_TOTAL_FILE_BYTES = 18 * 1024 * 1024;

// Base64 adds roughly one third to the binary payload. Leave additional room
// for JSON, filenames, prompts, and request headers.
export const MAX_JSON_BODY_BYTES = 26 * 1024 * 1024;

export type AcceptedFileType = (typeof ACCEPTED_FILE_TYPES)[number];

export function isAcceptedFileType(value: string): value is AcceptedFileType {
  return (ACCEPTED_FILE_TYPES as readonly string[]).includes(value);
}

export function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}
