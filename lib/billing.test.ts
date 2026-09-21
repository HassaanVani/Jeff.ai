import { describe, expect, it } from "vitest";
import {
  billingSnapshot,
  isUnlimitedAdminEmail,
  parseCreditPackId,
  reserveGeneration,
  rollbackGeneration,
} from "./billing";

describe("credit billing", () => {
  it("recognizes only the configured admin email", () => {
    expect(isUnlimitedAdminEmail(" HASSAAN.VANI1@GMAIL.COM ")).toBe(true);
    expect(isUnlimitedAdminEmail("someone@example.com")).toBe(false);
    expect(isUnlimitedAdminEmail(undefined)).toBe(false);
  });

  it("recognizes only configured packs", () => {
    expect(parseCreditPackId("exam")).toBe("exam");
    expect(parseCreditPackId("semester")).toBe("semester");
    expect(parseCreditPackId("unlimited")).toBeNull();
  });

  it("migrates the legacy free counter without granting extra trials", () => {
    expect(billingSnapshot({ generationsCount: 2, generationCredits: 10 })).toMatchObject({
      freeGenerationsUsed: 2,
      freeGenerationsRemaining: 0,
      generationCredits: 10,
      remainingGenerations: 10,
    });
    expect(billingSnapshot({ successfulGenerations: 2 })).toMatchObject({
      freeGenerationsUsed: 2,
      freeGenerationsRemaining: 0,
      remainingGenerations: 0,
    });
  });

  it("uses free generations before purchased credits", () => {
    expect(reserveGeneration({ freeGenerationsUsed: 1, generationCredits: 10 })).toEqual({
      kind: "free",
      updates: { freeGenerationsUsed: 2, generationsCount: 2, successfulGenerations: 1 },
    });
    expect(reserveGeneration({ freeGenerationsUsed: 2, generationCredits: 10 })).toEqual({
      kind: "credit",
      updates: { generationCredits: 9, successfulGenerations: 1 },
    });
  });

  it("fails closed when no generation remains", () => {
    expect(reserveGeneration({ freeGenerationsUsed: 2, generationCredits: 0 })).toBeNull();
  });

  it("preserves existing pro subscriptions during migration", () => {
    expect(reserveGeneration({ role: "pro", generationsCount: 99 })).toEqual({
      kind: "legacy-pro",
      updates: { successfulGenerations: 1 },
    });
  });

  it("allows the admin to generate after the account limit", () => {
    expect(reserveGeneration({
      email: "hassaan.vani1@gmail.com",
      freeGenerationsUsed: 2,
      generationCredits: 0,
      successfulGenerations: 12,
    })).toEqual({
      kind: "admin",
      updates: { successfulGenerations: 13 },
    });
  });

  it("refunds the exact reservation type after failure", () => {
    expect(rollbackGeneration({ freeGenerationsUsed: 2, successfulGenerations: 4 }, "free")).toEqual({
      successfulGenerations: 3,
      freeGenerationsUsed: 1,
      generationsCount: 1,
    });
    expect(rollbackGeneration({ generationCredits: 9, freeGenerationsUsed: 2, successfulGenerations: 4 }, "credit")).toEqual({
      successfulGenerations: 3,
      generationCredits: 10,
    });
  });
});
