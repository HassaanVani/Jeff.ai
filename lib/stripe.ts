import Stripe from "stripe";

// Initialize Stripe server-side. Billing only becomes active when the complete
// checkout + webhook configuration is present, so users cannot be charged by a
// partially configured deployment.
export const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

export const isStripeConfigured = !!(
  process.env.STRIPE_SECRET_KEY &&
  process.env.STRIPE_PRICE_ID &&
  process.env.STRIPE_WEBHOOK_SECRET
);
