# JEFF — Joint Exam Forecasting Framework

JEFF turns a student’s own course materials into professor-specific practice exams. It analyzes past exams, syllabi, notes, PDFs, and images for topic weighting, difficulty, structure, and recurring question patterns; then it generates a practice assessment with worked solutions, an answer key, an exam timer, PDF export, saved history, and optional sharing.

JEFF is a forecasting aid, not a claim that it can predict a real exam verbatim. Its core product hypothesis is testable: practice generated from a course’s actual materials should be more representative—and more useful—than a generic AI question generator.

## Current product flow

1. Sign in with Google (production) or use the local development identity.
2. Upload up to 10 supported PDF/image files, with an 18 MB combined request limit.
3. Run a curriculum/style analysis or generate immediately.
4. Generate a structured exam through Gemini, with schema and answer-key validation.
5. Review, export, take, self-grade, save, or share the exam.
6. After the real assessment, submit overlap feedback for the accuracy dataset.

## Architecture

- **Frontend:** Next.js App Router, React, CSS Modules, client-side MathJax, and jsPDF.
- **AI pipeline:** supported `@google/genai` SDK, Gemini 3.6 Flash by default, structured JSON outputs, retries, and a configurable backup model.
- **Authentication/data:** Firebase Auth in the browser; Firebase Admin for privileged server operations; Firestore for profiles, history, public-by-link exams, and feedback.
- **Billing:** Stripe Checkout, customer portal, signed webhooks, and transaction-safe quota reservations. Billing stays disabled unless its complete configuration is present.
- **Deployment:** Firebase App Hosting plus the Firestore rules in `firestore.rules`.

The two AI stages are intentionally separate:

```text
course files -> analysis profile -> constrained exam generation -> validation -> practice experience
```

## Local setup

Requirements: Node.js 22+ and a Gemini API key.

```bash
npm ci
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. Local development uses a development-only identity and skips cloud quota writes. Production authentication fails closed if Firebase is not configured.

For local testing against Firestore or Stripe, add Firebase Admin credentials and the optional billing values described in `.env.example`. Never commit `.env` or a service-account JSON file.

## Quality commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run check
```

`npm run check` is the release gate: lint, TypeScript, unit tests, and a production build.
The GitHub Actions workflow runs the same gate plus a dependency audit on every push and pull request.

## Production configuration

At minimum, configure `GEMINI_API_KEY` and every `NEXT_PUBLIC_FIREBASE_*` value. Firebase App Hosting supplies Application Default Credentials to the Admin SDK. Deploy `firestore.rules`; those rules prevent clients from changing subscription roles or quota counters, restrict shared-exam writes to their creator, and keep feedback private.

To enable billing, configure all Stripe values, register `/api/webhooks/stripe` as the webhook endpoint, subscribe it to checkout and subscription lifecycle events, set `APP_URL`, and set `NEXT_PUBLIC_BILLING_ENABLED=true`. A partial Stripe setup remains disabled by design.

## Important product constraints

- Uploaded material is sent to Google’s Gemini API for processing. This needs explicit disclosure in a privacy policy and in-product consent before a public launch.
- Shared exam links are readable by anyone who has the link and currently include solutions.
- Inline uploads are intentionally limited. Larger or repeatedly reused corpora should move to Gemini’s Files API or object storage.
- The repository does not yet contain a blinded benchmark proving forecast quality. Accuracy claims should be based on a versioned evaluation set, not anecdotes.
- Generated questions and solutions can be wrong. The UI and launch messaging should set that expectation and offer a clear report/correction path.

## Repository map

```text
app/                    UI, shared-exam page, and API routes
app/components/         upload, analysis, exam, progress, and math UI
lib/gemini/             prompts, Gemini client, schemas, and output validation
lib/request-validation  request, file-signature, and payload validation
lib/firebase-admin.ts   privileged server-side Firebase access
lib/storage.ts          Firestore/local exam history
firestore.rules         client authorization boundary
```
