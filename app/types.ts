export type AppState = "ready" | "analyzing" | "analysis" | "generating" | "exam" | "taking";

export interface FileData {
  base64: string;
  mimeType: string;
  name: string;
}

export interface UploadedFile {
  id: string;
  file: File;
  preview?: string;
}

export interface UserAnswer {
  questionNum: number;
  answer: string;
  isCorrect?: boolean;
  isPartial?: boolean;
}
