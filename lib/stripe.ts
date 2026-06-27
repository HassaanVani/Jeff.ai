import Stripe from "stripe";

// Initialize Stripe server-side instance.
// Gracefully holds null if key is missing (allowing mock checkout fallbacks in routes).
export const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

export const isStripeConfigured = !!process.env.STRIPE_SECRET_KEY;
