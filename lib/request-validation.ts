import type { AnalysisResult } from "./gemini/client";
import { DOCUMENT_ROLES, type DocumentRole, type ExamBlueprint } from "./jeff/types";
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
  role: DocumentRole;
}

export interface ValidatedGenerateOptions {
  numQuestions?: number;
  examTitle?: string;
  timeLimit?: string;
  totalPoints?: number;
  verifySolutions?: boolean;
  harderThanExpected?: boolean;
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
    const role = item.role === undefined ? "auto" : item.role;
    if (typeof role !== "string" || !DOCUMENT_ROLES.includes(role as DocumentRole)) {
      throw new RequestValidationError(`files[${index}].role is invalid`);
    }
    return { base64: item.base64, mimeType, name, role: role as DocumentRole };
  });
}

function parseEvidence(value: unknown, field: string) {
  if (!Array.isArray(value) || value.length > 30) {
    throw new RequestValidationError(`${field} is invalid`);
  }
  return value.map((entry, index) => {
    if (!isRecord(entry)) throw new RequestValidationError(`${field}[${index}] is invalid`);
    let page: number | undefined;
    if (entry.page !== undefined && entry.page !== null) {
      if (!Number.isInteger(entry.page) || (entry.page as number) < 1 || (entry.page as number) > 10_000) {
        throw new RequestValidationError(`${field}[${index}].page is invalid`);
      }
      page = entry.page as number;
    }
    return {
      documentName: requireString(entry.documentName, `${field}[${index}].documentName`, 255),
      page,
      description: requireString(entry.description, `${field}[${index}].description`, 500),
    };
  });
}

function parseBlueprint(value: unknown): ExamBlueprint | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isRecord(value)) throw new RequestValidationError("analysis.blueprint is invalid");
  const count = value.topLevelQuestionCount;
  const totalPoints = value.totalPoints;
  const timeLimitMinutes = value.timeLimitMinutes;
  if (!Number.isInteger(count) || (count as number) < MIN_QUESTION_COUNT || (count as number) > MAX_QUESTION_COUNT) {
    throw new RequestValidationError("analysis.blueprint.topLevelQuestionCount is invalid");
  }
  if (!Number.isInteger(totalPoints) || (totalPoints as number) < 1 || (totalPoints as number) > 1_000) {
    throw new RequestValidationError("analysis.blueprint.totalPoints is invalid");
  }
  if (!Number.isInteger(timeLimitMinutes) || (timeLimitMinutes as number) < 1 || (timeLimitMinutes as number) > 1_440) {
    throw new RequestValidationError("analysis.blueprint.timeLimitMinutes is invalid");
  }
  if (!Array.isArray(value.slots) || value.slots.length !== count) {
    throw new RequestValidationError("analysis.blueprint.slots must match the question count");
  }
  const slots = value.slots.map((slot, index) => {
    if (!isRecord(slot)) throw new RequestValidationError(`analysis.blueprint.slots[${index}] is invalid`);
    const questionType = slot.questionType;
    if (!["multiple-choice", "short-answer", "free-response", "calculation"].includes(String(questionType))) {
      throw new RequestValidationError(`analysis.blueprint.slots[${index}].questionType is invalid`);
    }
    const difficulty = slot.difficulty;
    if (!["routine", "transfer", "synthesis"].includes(String(difficulty))) {
      throw new RequestValidationError(`analysis.blueprint.slots[${index}].difficulty is invalid`);
    }
    for (const [key, max] of [["points", 1_000], ["estimatedMinutes", 1_440], ["subpartCount", 20]] as const) {
      if (!Number.isInteger(slot[key]) || (slot[key] as number) < (key === "subpartCount" ? 0 : 1) || (slot[key] as number) > max) {
        throw new RequestValidationError(`analysis.blueprint.slots[${index}].${key} is invalid`);
      }
    }
    for (const key of ["requiresDiagram", "requiresExplanation", "multiStep"] as const) {
      if (typeof slot[key] !== "boolean") throw new RequestValidationError(`analysis.blueprint.slots[${index}].${key} is invalid`);
    }
    return {
      number: index + 1,
      topics: stringArray(slot.topics, `analysis.blueprint.slots[${index}].topics`, 10),
      questionType: questionType as ExamBlueprint["slots"][number]["questionType"],
      points: slot.points as number,
      estimatedMinutes: slot.estimatedMinutes as number,
      subpartCount: slot.subpartCount as number,
      difficulty: difficulty as ExamBlueprint["slots"][number]["difficulty"],
      requiresDiagram: slot.requiresDiagram as boolean,
      requiresExplanation: slot.requiresExplanation as boolean,
      multiStep: slot.multiStep as boolean,
      stylePattern: requireString(slot.stylePattern, `analysis.blueprint.slots[${index}].stylePattern`, 500),
      evidence: parseEvidence(slot.evidence, `analysis.blueprint.slots[${index}].evidence`),
    };
  });
  const confidence = value.confidence;
  if (!["low", "medium", "high"].includes(String(confidence))) {
    throw new RequestValidationError("analysis.blueprint.confidence is invalid");
  }
  if (slots.reduce((sum, slot) => sum + slot.points, 0) !== totalPoints) {
    throw new RequestValidationError("analysis.blueprint points do not sum to totalPoints");
  }
  if (slots.reduce((sum, slot) => sum + slot.estimatedMinutes, 0) !== timeLimitMinutes) {
    throw new RequestValidationError("analysis.blueprint minutes do not sum to timeLimitMinutes");
  }
  return {
    version: 1,
    topLevelQuestionCount: count as number,
    totalPoints: totalPoints as number,
    timeLimitMinutes: timeLimitMinutes as number,
    instructions: stringArray(value.instructions, "analysis.blueprint.instructions", 20),
    confidence: confidence as ExamBlueprint["confidence"],
    uncertainties: stringArray(value.uncertainties, "analysis.blueprint.uncertainties", 20),
    slots,
  };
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

  const result: AnalysisResult = {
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
  result.blueprint = parseBlueprint(value.blueprint);
  if (Array.isArray(value.documentProfiles)) {
    result.documentProfiles = value.documentProfiles.map((profile, index) => {
      if (!isRecord(profile)) throw new RequestValidationError(`analysis.documentProfiles[${index}] is invalid`);
      const role = profile.role;
      const roleSource = profile.roleSource;
      if (!DOCUMENT_ROLES.includes(role as DocumentRole) || role === "auto") throw new RequestValidationError(`analysis.documentProfiles[${index}].role is invalid`);
      if (roleSource !== "student" && roleSource !== "inferred") throw new RequestValidationError(`analysis.documentProfiles[${index}].roleSource is invalid`);
      return {
        name: requireString(profile.name, `analysis.documentProfiles[${index}].name`, 255),
        role: role as NonNullable<AnalysisResult["documentProfiles"]>[number]["role"],
        roleSource,
        summary: requireString(profile.summary, `analysis.documentProfiles[${index}].summary`, 500),
      };
    });
  }
  if (Array.isArray(value.observations)) {
    result.observations = value.observations.map((observation, index) => {
      if (!isRecord(observation)) throw new RequestValidationError(`analysis.observations[${index}] is invalid`);
      return {
        observation: requireString(observation.observation, `analysis.observations[${index}].observation`, 500),
        evidence: parseEvidence(observation.evidence, `analysis.observations[${index}].evidence`),
      };
    });
  }
  return result;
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
    totalPoints: value.totalPoints === undefined ? undefined : (() => {
      if (!Number.isInteger(value.totalPoints) || (value.totalPoints as number) < 1 || (value.totalPoints as number) > 1_000) {
        throw new RequestValidationError("options.totalPoints must be between 1 and 1000");
      }
      return value.totalPoints as number;
    })(),
    verifySolutions: value.verifySolutions === undefined ? undefined : (() => {
      if (typeof value.verifySolutions !== "boolean") throw new RequestValidationError("options.verifySolutions must be a boolean");
      return value.verifySolutions;
    })(),
    harderThanExpected: value.harderThanExpected === undefined ? undefined : (() => {
      if (typeof value.harderThanExpected !== "boolean") throw new RequestValidationError("options.harderThanExpected must be a boolean");
      return value.harderThanExpected;
    })(),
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
