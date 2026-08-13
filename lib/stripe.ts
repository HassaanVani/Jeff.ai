import Stripe from "stripe";
import type { CreditPackId } from "./billing";

// Initialize Stripe server-side. Billing only becomes active when the complete
// checkout + webhook configuration is present, so users cannot be charged by a
// partially configured deployment.
export const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

export const isBillingEnabled = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";

export const isStripeConfigured = !!(
  process.env.STRIPE_SECRET_KEY &&
  process.env.STRIPE_EXAM_PACK_PRICE_ID &&
  process.env.STRIPE_SEMESTER_PACK_PRICE_ID &&
  process.env.STRIPE_WEBHOOK_SECRET
);

export function getStripePriceId(packId: CreditPackId): string | null {
  const value = packId === "exam"
    ? process.env.STRIPE_EXAM_PACK_PRICE_ID
    : process.env.STRIPE_SEMESTER_PACK_PRICE_ID;
  return value?.trim() || null;
}
