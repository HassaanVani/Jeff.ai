# Jeff.ai

## Project description

AI-assisted exam-analysis application that uploads material, generates and evaluates practice exams, and supports paid access.

## Architecture

Next.js pages and API routes form the web/API boundary; `lib/` owns Gemini, Firebase, Stripe, PDF, validation, and storage adapters; `benchmarks/` holds evaluation fixtures.

## Technology

Next.js • TypeScript • Gemini • Firebase • Stripe

## Run locally

`npm install && npm run dev`

## Repository guide

The implementation is organized so that entry points remain thin and domain-specific logic stays in the modules named above. Configuration, assets, and deployment files are kept separate from application code. Review the source tree before changing behavior, and keep secrets in local environment files rather than committing them.
