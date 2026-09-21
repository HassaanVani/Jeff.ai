# Jeff.ai

## Project description

AI-assisted exam-analysis application that uploads material, generates and evaluates practice exams, and supports paid access.

## Architecture

Next.js pages and API routes form the web/API boundary; `lib/` owns Gemini, Firebase, Stripe, PDF, validation, and storage adapters; `benchmarks/` holds evaluation fixtures.

## Technology

Next.js • TypeScript • Gemini • Firebase • Stripe

## Run locally

`npm install && npm run dev`

## Gemini models

Analysis and exam generation use this ordered fallback hierarchy: `gemini-3.8-flash` →
`gemini-3.7-flash` → `gemini-3.6-flash` → `gemini-3.5-flash-lite` →
`gemini-3.1-flash-lite`. Set `GEMINI_MODELS` to an ordered, comma-separated list
to override it. The same hierarchy applies to draft generation, repair, and
solution verification; after a model fails, later calls in that request stay on
the next working model. All calls use `LOW` thinking because 3.7 and 3.8 reject
`MINIMAL`. Actual free-tier quotas are project-specific and can be checked in
[Google AI Studio](https://aistudio.google.com/rate-limit).

## Billing launch checklist

JEFF offers two free successful exam generations, then one-time credit packs.
The Exam Pack is $5.99 for 10 generations and the Semester Pack is $19.99 for
40. Credits never expire, and a failed generation is refunded automatically.

1. In Stripe, create one-time prices for $5.99 and $19.99.
2. Configure `STRIPE_SECRET_KEY`, `STRIPE_EXAM_PACK_PRICE_ID`,
   `STRIPE_SEMESTER_PACK_PRICE_ID`, and `STRIPE_WEBHOOK_SECRET`.
3. Subscribe the webhook to `checkout.session.completed` and
   `checkout.session.async_payment_succeeded`. Keep the subscription lifecycle
   events enabled while any legacy Pro subscription remains active.
4. Set `APP_URL` to the production origin.
5. Set `NEXT_PUBLIC_BILLING_ENABLED=true` for both build and runtime only after
   the Stripe configuration is complete.

Do not remove the old recurring Stripe price or subscription webhook handling
while legacy Pro subscribers remain active.

## Legal launch checklist

The site publishes its Terms of Service at `/terms` and Privacy Policy at
`/privacy`. Before public launch, provision the `legal@jeff.ai` inbox or set
`NEXT_PUBLIC_LEGAL_CONTACT_EMAIL` to a monitored address. Confirm the operator's
legal name, address, and governing jurisdiction with qualified counsel, then
update the documents if counsel requires those details.

## Repository guide

The implementation is organized so that entry points remain thin and domain-specific logic stays in the modules named above. Configuration, assets, and deployment files are kept separate from application code. Review the source tree before changing behavior, and keep secrets in local environment files rather than committing them.
