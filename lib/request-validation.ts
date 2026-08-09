import type { AnalysisResult } from "./gemini/client";
import {
  MAX_QUESTION_COUNT,
  MIN_QUESTION_COUNT,
  type ExamGuidance,
  type TopicStructure,
} from "./exam-guidance";
import {
  isAcceptedFileType,
  MAX_FILE_BYTES,
  MAX_JSON_BODY_BYTES,
  MAX_TOTAL_FILE_BYTES,
  MAX_UPLOAD_FILES,
} from "./upload-limits";

export interface ValidatedFileData {
  base64: string;
  mimeType: string;
  name: string;
}

export interface ValidatedGenerateOptions {
  numQuestions?: number;
  examTitle?: string;
  timeLimit?: string;
}

export class RequestValidationError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "RequestValidationError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") {
    throw new RequestValidationError(`${field} must be a string`);
  }
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new RequestValidationError(`${field} must be between 1 and ${maxLength} characters`);
  }
  return normalized;
}

function optionalString(value: unknown, field: string, maxLength: number): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return requireString(value, field, maxLength);
}

function stringArray(value: unknown, field: string, maxItems = 25): string[] {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new RequestValidationError(`${field} must be an array with at most ${maxItems} items`);
  }
  return value.map((item, index) => requireString(item, `${field}[${index}]`, 500));
}

function decodedBase64Size(value: string): number {
  if (value.length === 0 || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new RequestValidationError("File data is not valid base64");
  }
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  return (value.length / 4) * 3 - padding;
}

function hasExpectedSignature(base64: string, mimeType: string): boolean {
  const header = Buffer.from(base64.slice(0, 24), "base64");
  if (mimeType === "application/pdf") return header.subarray(0, 5).toString() === "%PDF-";
  if (mimeType === "image/png") return header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimeType === "image/jpeg") return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  if (mimeType === "image/webp") {
    return header.subarray(0, 4).toString() === "RIFF" && header.subarray(8, 12).toString() === "WEBP";
  }
  return false;
}

export function validateFiles(value: unknown): ValidatedFileData[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new RequestValidationError("At least one file is required");
  }
  if (value.length > MAX_UPLOAD_FILES) {
    throw new RequestValidationError(`A maximum of ${MAX_UPLOAD_FILES} files is allowed`, 413);
  }

  let totalBytes = 0;
  return value.map((item, index) => {
    if (!isRecord(item)) throw new RequestValidationError(`files[${index}] is invalid`);
    const name = requireString(item.name, `files[${index}].name`, 255);
    const mimeType = requireString(item.mimeType, `files[${index}].mimeType`, 100);
    if (!isAcceptedFileType(mimeType)) {
      throw new RequestValidationError(`${name} has an unsupported file type`);
    }
    if (typeof item.base64 !== "string") {
      throw new RequestValidationError(`${name} is missing file data`);
    }
    const bytes = decodedBase64Size(item.base64);
    if (bytes > MAX_FILE_BYTES) {
      throw new RequestValidationError(`${name} exceeds the per-file size limit`, 413);
    }
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_FILE_BYTES) {
      throw new RequestValidationError("The combined upload exceeds the request size limit", 413);
    }
    if (!hasExpectedSignature(item.base64, mimeType)) {
      throw new RequestValidationError(`${name} does not match its declared file type`);
    }
    return { base64: item.base64, mimeType, name };
  });
}

export function validateAnalysis(value: unknown): AnalysisResult {
  if (!isRecord(value)) throw new RequestValidationError("analysis is invalid");
  if (!Array.isArray(value.topics) || value.topics.length === 0 || value.topics.length > 25) {
    throw new RequestValidationError("analysis.topics is invalid");
  }
  const topics = value.topics.map((topic, index) => {
    if (!isRecord(topic)) throw new RequestValidationError(`analysis.topics[${index}] is invalid`);
    const percentage = topic.percentage;
    if (typeof percentage !== "number" || !Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      throw new RequestValidationError(`analysis.topics[${index}].percentage is invalid`);
    }
    return {
      topic: requireString(topic.topic, `analysis.topics[${index}].topic`, 200),
      percentage,
      subtopics: stringArray(topic.subtopics, `analysis.topics[${index}].subtopics`, 30),
    };
  });

  if (!isRecord(value.questionStyle)) {
    throw new RequestValidationError("analysis.questionStyle is invalid");
  }
  const rawQuestionTypes = value.questionStyle.questionTypes;
  if (!Array.isArray(rawQuestionTypes) || rawQuestionTypes.length > 20) {
    throw new RequestValidationError("analysis.questionStyle.questionTypes is invalid");
  }
  const questionTypes = rawQuestionTypes.map((questionType, index) => {
    if (!isRecord(questionType)) {
      throw new RequestValidationError(`analysis.questionStyle.questionTypes[${index}] is invalid`);
    }
    const frequency = questionType.frequency;
    if (typeof frequency !== "number" || !Number.isFinite(frequency) || frequency < 0 || frequency > 100) {
      throw new RequestValidationError(`analysis.questionStyle.questionTypes[${index}].frequency is invalid`);
    }
    return {
      type: requireString(questionType.type, `analysis.questionStyle.questionTypes[${index}].type`, 100),
      frequency,
    };
  });
  if (typeof value.questionStyle.prefersSituational !== "boolean") {
    throw new RequestValidationError("analysis.questionStyle.prefersSituational is invalid");
  }

  let detectedQuestionCount: number | undefined;
  if (value.detectedQuestionCount !== undefined && value.detectedQuestionCount !== null) {
    if (!Number.isInteger(value.detectedQuestionCount) ||
      (value.detectedQuestionCount as number) < MIN_QUESTION_COUNT ||
      (value.detectedQuestionCount as number) > MAX_QUESTION_COUNT) {
      throw new RequestValidationError(
        `analysis.detectedQuestionCount must be between ${MIN_QUESTION_COUNT} and ${MAX_QUESTION_COUNT}`
      );
    }
    detectedQuestionCount = value.detectedQuestionCount as number;
  }

  return {
    topics,
    styleObservations: stringArray(value.styleObservations, "analysis.styleObservations"),
    questionStyle: {
      questionTypes,
      prefersSituational: value.questionStyle.prefersSituational,
      formatNotes: stringArray(value.questionStyle.formatNotes, "analysis.questionStyle.formatNotes"),
      commonPatterns: stringArray(value.questionStyle.commonPatterns, "analysis.questionStyle.commonPatterns"),
    },
    instructorTendencies: stringArray(value.instructorTendencies, "analysis.instructorTendencies"),
    difficultyLevel: requireString(value.difficultyLevel, "analysis.difficultyLevel", 100),
    recommendations: stringArray(value.recommendations, "analysis.recommendations"),
    detectedQuestionCount,
  };
}

export function validateGenerateOptions(value: unknown): ValidatedGenerateOptions | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isRecord(value)) throw new RequestValidationError("options is invalid");
  let numQuestions: number | undefined;
  if (value.numQuestions !== undefined) {
    if (!Number.isInteger(value.numQuestions) ||
      (value.numQuestions as number) < MIN_QUESTION_COUNT ||
      (value.numQuestions as number) > MAX_QUESTION_COUNT) {
      throw new RequestValidationError(
        `options.numQuestions must be between ${MIN_QUESTION_COUNT} and ${MAX_QUESTION_COUNT}`
      );
    }
    numQuestions = value.numQuestions as number;
  }
  return {
    numQuestions,
    examTitle: optionalString(value.examTitle, "options.examTitle", 120),
    timeLimit: optionalString(value.timeLimit, "options.timeLimit", 50),
  };
}

export function validateExamGuidance(value: unknown): ExamGuidance {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) throw new RequestValidationError("guidance is invalid");

  let exactQuestionCount: number | undefined;
  if (value.exactQuestionCount !== undefined && value.exactQuestionCount !== null) {
    if (!Number.isInteger(value.exactQuestionCount) ||
      (value.exactQuestionCount as number) < MIN_QUESTION_COUNT ||
      (value.exactQuestionCount as number) > MAX_QUESTION_COUNT) {
      throw new RequestValidationError(
        `guidance.exactQuestionCount must be between ${MIN_QUESTION_COUNT} and ${MAX_QUESTION_COUNT}`
      );
    }
    exactQuestionCount = value.exactQuestionCount as number;
  }

  let topicStructure: TopicStructure | undefined;
  if (value.topicStructure !== undefined && value.topicStructure !== null && value.topicStructure !== "") {
    if (value.topicStructure !== "one-topic-per-question" && value.topicStructure !== "mixed-topics") {
      throw new RequestValidationError("guidance.topicStructure is invalid");
    }
    topicStructure = value.topicStructure;
  }

  if (value.everyQuestionMultiStep !== undefined && typeof value.everyQuestionMultiStep !== "boolean") {
    throw new RequestValidationError("guidance.everyQuestionMultiStep must be a boolean");
  }

  return {
    exactQuestionCount,
    topicStructure,
    everyQuestionMultiStep: value.everyQuestionMultiStep === true || undefined,
    additionalInstructions: optionalString(
      value.additionalInstructions,
      "guidance.additionalInstructions",
      1_000
    ),
  };
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    throw new RequestValidationError("Request body is too large", 413);
  }
  try {
    const value: unknown = await request.json();
    if (!isRecord(value)) throw new RequestValidationError("Request body must be a JSON object");
    return value;
  } catch (error) {
    if (error instanceof RequestValidationError) throw error;
    throw new RequestValidationError("Request body contains invalid JSON");
  }
}
