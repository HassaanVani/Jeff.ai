export const FREE_GENERATION_LIMIT = 2;
export const UNLIMITED_ADMIN_EMAIL = "hassaan.vani1@gmail.com";

export const CREDIT_PACKS = {
  exam: {
    id: "exam",
    name: "Exam Pack",
    credits: 10,
    priceCents: 599,
    priceLabel: "$5.99",
    description: "Ten complete practice exam generations.",
  },
  semester: {
    id: "semester",
    name: "Semester Pack",
    credits: 40,
    priceCents: 1999,
    priceLabel: "$19.99",
    description: "Forty generations for a full semester of exams.",
  },
} as const;

export type CreditPackId = keyof typeof CREDIT_PACKS;
export type GenerationReservationKind = "free" | "credit" | "legacy-pro" | "admin";

export interface BillingProfile {
  role?: unknown;
  generationsCount?: unknown;
  freeGenerationsUsed?: unknown;
  generationCredits?: unknown;
  successfulGenerations?: unknown;
  email?: unknown;
}

function nonnegativeInteger(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}

export function parseCreditPackId(value: unknown): CreditPackId | null {
  return typeof value === "string" && value in CREDIT_PACKS ? value as CreditPackId : null;
}

export function isUnlimitedAdminEmail(value: unknown): boolean {
  return typeof value === "string" && value.trim().toLowerCase() === UNLIMITED_ADMIN_EMAIL;
}

export function billingSnapshot(profile: BillingProfile) {
  const legacyCount = nonnegativeInteger(profile.generationsCount);
  const successfulGenerations = nonnegativeInteger(profile.successfulGenerations);
  const storedFreeGenerationsUsed = profile.freeGenerationsUsed === undefined
    ? Math.min(legacyCount, FREE_GENERATION_LIMIT)
    : Math.min(nonnegativeInteger(profile.freeGenerationsUsed), FREE_GENERATION_LIMIT);
  const freeGenerationsUsed = Math.min(
    Math.max(storedFreeGenerationsUsed, successfulGenerations),
    FREE_GENERATION_LIMIT,
  );
  const generationCredits = nonnegativeInteger(profile.generationCredits);
  const legacyPro = profile.role === "pro";
  const unlimitedAdmin = isUnlimitedAdminEmail(profile.email);
  return {
    freeGenerationsUsed,
    freeGenerationsRemaining: Math.max(0, FREE_GENERATION_LIMIT - freeGenerationsUsed),
    generationCredits,
    remainingGenerations: legacyPro || unlimitedAdmin
      ? null
      : Math.max(0, FREE_GENERATION_LIMIT - freeGenerationsUsed) + generationCredits,
    successfulGenerations,
    legacyPro,
    unlimitedAdmin,
  };
}

export function reserveGeneration(profile: BillingProfile): {
  kind: GenerationReservationKind;
  updates: Record<string, number>;
} | null {
  const snapshot = billingSnapshot(profile);
  const successfulGenerations = snapshot.successfulGenerations + 1;
  if (snapshot.unlimitedAdmin) {
    return { kind: "admin", updates: { successfulGenerations } };
  }
  if (snapshot.legacyPro) {
    return { kind: "legacy-pro", updates: { successfulGenerations } };
  }
  if (snapshot.freeGenerationsRemaining > 0) {
    const freeGenerationsUsed = snapshot.freeGenerationsUsed + 1;
    return {
      kind: "free",
      updates: { freeGenerationsUsed, generationsCount: freeGenerationsUsed, successfulGenerations },
    };
  }
  if (snapshot.generationCredits > 0) {
    return {
      kind: "credit",
      updates: { generationCredits: snapshot.generationCredits - 1, successfulGenerations },
    };
  }
  return null;
}

export function rollbackGeneration(
  profile: BillingProfile,
  kind: GenerationReservationKind,
): Record<string, number> {
  const snapshot = billingSnapshot(profile);
  const updates: Record<string, number> = {
    successfulGenerations: Math.max(0, snapshot.successfulGenerations - 1),
  };
  if (kind === "free") {
    const freeGenerationsUsed = Math.max(0, snapshot.freeGenerationsUsed - 1);
    updates.freeGenerationsUsed = freeGenerationsUsed;
    updates.generationsCount = freeGenerationsUsed;
  }
  if (kind === "credit") updates.generationCredits = snapshot.generationCredits + 1;
  return updates;
}
