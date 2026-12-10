# DESIGN.md — JEFF Frontend & System Design

This document is the authoritative reference for JEFF's frontend architecture. It covers the design system, component hierarchy, state machine, data flow patterns, and how the client communicates with the backend API layer and external services.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Frontend State Machine](#2-frontend-state-machine)
3. [Component Hierarchy](#3-component-hierarchy)
4. [Design System](#4-design-system)
5. [Component Specifications](#5-component-specifications)
6. [Data Flow & Communication](#6-data-flow--communication)
7. [MathJax Rendering Pipeline](#7-mathjax-rendering-pipeline)
8. [PDF Export Pipeline](#8-pdf-export-pipeline)
9. [Authentication & Authorization Flow](#9-authentication--authorization-flow)
10. [Persistence Layer](#10-persistence-layer)
11. [Monetization UI](#11-monetization-ui)
12. [Responsive Behavior](#12-responsive-behavior)
13. [File Map](#13-file-map)

---

## 1. Architecture Overview

JEFF is a Next.js 16 application using the App Router. The frontend is a single-page client component (`"use client"`) that acts as a state machine, rendering different component subtrees based on the current `AppState`. The backend consists of Next.js API Routes that proxy requests to Google's Gemini API.

```
┌─────────────────────────────────────────────────────────────┐
│                        Browser                              │
│                                                             │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  page.tsx (State Machine Coordinator)                 │  │
│  │                                                       │  │
│  │  ┌──────────┐ ┌────────────┐ ┌──────────────────────┐│  │
│  │  │FileUpload│ │ProgressBar │ │AnalysisView          ││  │
│  │  └──────────┘ └────────────┘ └──────────────────────┘│  │
│  │  ┌──────────────────────┐ ┌──────────────────────────┐│  │
│  │  │ExamPreview           │ │ExamTaker                 ││  │
│  │  │  └─MathRenderer      │ │  ├─MathRenderer          ││  │
│  │  │  └─ShareExam         │ │  ├─QuestionNav           ││  │
│  │  └──────────────────────┘ │  ├─SelfGrade             ││  │
│  │                           │  └─AccuracyFeedback      ││  │
│  │                           └──────────────────────────┘│  │
│  └───────────────────────────────────────────────────────┘  │
│           │                    │                  │          │
│     fetch POST            localStorage       MathJax        │
│     + Bearer token        / Firestore       /tex-svg.js     │
│           │                    │                  │          │
└───────────┼────────────────────┼──────────────────┼──────────┘
            │                    │                  │
            ▼                    ▼                  │
┌──────────────────┐   ┌──────────────────┐        │
│  API Routes      │   │  Firebase        │        │
│  /api/analyze    │   │  Auth + Firestore│        │
│  /api/generate   │   └──────────────────┘        │
│  /api/checkout   │                               │
│  /api/portal     │          ┌─────────────────┐  │
│  /api/webhooks   │          │ public/tex-svg.js│◄─┘
└────────┬─────────┘          │ (2.1MB MathJax) │
         │                    └─────────────────┘
         ▼
┌──────────────────┐   ┌──────────────────┐
│  Gemini API      │   │  Stripe API      │
│  Flash / Pro     │   │  Checkout / Portal│
└──────────────────┘   └──────────────────┘
```

### Key Architectural Decisions

| Decision | Rationale |
|:---|:---|
| Single `page.tsx` state machine | All views share heavy state (files, analysis, exam, user, history). Lifting state into a coordinator avoids prop drilling across route boundaries. |
| CSS Modules over Tailwind | Full control over the design system, no class-name bloat, zero runtime cost, and co-location with component logic. |
| `"use client"` root | The entire app is interactive (file uploads, drag-and-drop, timers, MathJax DOM mutation). Server components would add complexity with no benefit here. |
| Local MathJax bundle | `/tex-svg.js` (2.1 MB) is self-hosted to eliminate CDN latency, avoid CORS issues, and guarantee offline typesetting. |
| API Routes as proxy layer | Keeps the Gemini API key server-side. Also centralizes auth verification, rate limiting, and quota enforcement. |

---

## 2. Frontend State Machine

The app renders exactly one primary view at a time, determined by the `AppState` discriminant. Transitions are driven by user actions and API responses.

```
                    ┌──────────────────┐
                    │                  │
              ┌─────│     ready        │◄────────────────────┐
              │     │  (FileUpload)    │                     │
              │     └───────┬──┬───────┘                     │
              │             │  │                             │
              │    Analyze  │  │  Quick Generate             │
              │             │  │                             │
              │             ▼  ▼                             │
              │     ┌──────────────────┐                     │
              │     │   analyzing /    │                     │
              │     │   generating     │──── Cancel ──────────┘
              │     │  (ProgressBar)   │
              │     └───────┬──┬───────┘
              │             │  │
              │    Analysis │  │  Exam (skip)
              │    result   │  │
              │             ▼  │
              │     ┌──────────┴───────┐
              │     │   analysis       │
              │     │  (AnalysisView)  │
              │     └───────┬──────────┘
              │             │
              │        Generate
              │             │
              │             ▼
              │     ┌──────────────────┐
              │     │   generating     │──── Cancel ──► analysis
              │     │  (ProgressBar)   │
              │     └───────┬──────────┘
              │             │
              │         Exam JSON
              │             │
              │             ▼
              │     ┌──────────────────┐
              │     │     exam         │
    Reset ────┤     │  (ExamPreview)   │
              │     └───────┬──────────┘
              │             │
              │        Take Exam
              │             │
              │             ▼
              │     ┌──────────────────┐
              │     │    taking        │
              │     │  (ExamTaker)     │──── Back ──► exam
              │     └──────────────────┘
              │
              └──── handleReset() from any state
```

### State Definitions

| State | Type | Component Rendered | Entry Condition |
|:---|:---|:---|:---|
| `ready` | Idle | `FileUpload` | Initial load, reset, or cancel from `analyzing` |
| `analyzing` | Loading | `ProgressBar` | User clicks "Analyze first" |
| `analysis` | Idle | `AnalysisView` | Analysis API returns successfully |
| `generating` | Loading | `ProgressBar` | User clicks "Generate exam" (from analysis or quick) |
| `exam` | Idle | `ExamPreview` | Generation API returns successfully |
| `taking` | Active | `ExamTaker` | User clicks "Take Exam" |

### Cancellation

Loading states (`analyzing`, `generating`) store an `AbortController` ref. Clicking "Cancel" aborts the in-flight fetch and reverts to the `preLoadingStateRef` — the state the user was in before the loading began (`ready` or `analysis`).

---

## 3. Component Hierarchy

```
RootLayout (layout.tsx)
  └── Home (page.tsx) ─── State Machine Coordinator
        │
        ├── [Auth Gate]
        │     ├── Loading spinner (authLoading)
        │     └── Login card (no user)
        │
        ├── Header
        │     ├── Brand logo + reset button
        │     ├── "New" button (when state ≠ ready)
        │     └── User info (avatar, name, PRO badge, billing/upgrade, sign out)
        │
        ├── Error bar (dismissable)
        │
        ├── Dashboard container (flex row)
        │     ├── Sidebar (history list, 260px fixed)
        │     │     ├── Sidebar header ("History" + "+ New")
        │     │     └── Sidebar items (load, rename, delete)
        │     │
        │     └── Main content area (flex: 1)
        │           ├── Upgrade bar (1 of 2 used, conditional)
        │           ├── Paywall section (quota exhausted, conditional)
        │           │
        │           ├── [state: ready]     → FileUpload
        │           ├── [state: analyzing] → ProgressBar (phase="analyzing")
        │           ├── [state: generating]→ ProgressBar (phase="generating")
        │           ├── [state: analysis]  → AnalysisView
        │           ├── [state: exam]      → ExamPreview
        │           └── [state: taking]    → ExamTaker
        │
        └── /exam/[id] (separate route)
              ├── Header (with "Shared Exam" badge)
              ├── ExamPreview or ExamTaker
              └── Loads exam from Firestore → localStorage fallback
```

---

## 4. Design System

The design system is defined in `globals.css` as CSS custom properties and reset rules. All component styles in `page.module.css` consume these tokens exclusively — no hard-coded colors, fonts, or spacing values appear in component styles.

### 4.1 Color Palette

```
Backgrounds (dark neutral scale):
  --bg-primary:     #0c0c0e    Base app background
  --bg-secondary:   #141416    Cards, sidebar, elevated containers
  --bg-tertiary:    #1c1c1f    Inputs, nested elements, code blocks
  --bg-elevated:    #242428    Scrollbar thumbs, deeply nested elements

Text (high contrast, desaturated):
  --text-primary:   #ececef    Body text, headings
  --text-secondary: #8b8b92    Descriptions, metadata
  --text-muted:     #56565c    Labels, placeholders, disabled text

Accent (indigo):
  --accent-primary:       #6366f1    Buttons, links, active states
  --accent-primary-hover: #818cf8    Hover states
  --accent-secondary:     #4f46e5    Button hover backgrounds
  --accent-muted:         rgba(99,102,241,0.1)  Badges, subtle highlights

Semantic:
  --success:  #22c55e    Correct answers, success states
  --warning:  #eab308    Partial answers, timer warnings
  --error:    #ef4444    Incorrect answers, errors, timer danger
```

### 4.2 Typography

| Property | Value |
|:---|:---|
| Sans-serif | `'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` |
| Monospace | `'IBM Plex Mono', 'Fira Code', monospace` |
| Base size | `16px` (html root) |
| Letter spacing | `-0.01em` body, `-0.02em` headings |
| Line height | `1.5` body, `1.25` headings, `1.6` paragraphs |
| Font smoothing | `-webkit-font-smoothing: antialiased` |

#### Type Scale

| Element | Size | Weight | Usage |
|:---|:---|:---|:---|
| h1 | `2rem` | 600 | Page titles (login) |
| h2 | `1.5rem` | 600 | Section titles |
| h3 | `1.125rem` | 600 | Card headers |
| Body | `0.875rem` | 400 | Default UI text |
| Small | `0.8125rem` | 400 | Descriptions, list items |
| Caption | `0.75rem` | 500 | Metadata, file chips |
| Micro | `0.6875rem` | 600 | Sidebar labels, category headers |
| Tiny | `0.625rem` | 600 | Point badges, rationale labels |

### 4.3 Spacing

A strict 4px grid system. All spacing uses `--space-{n}` tokens where `n` maps to `n × 0.25rem`:

```
--space-1:  0.25rem  (4px)     --space-8:  2rem    (32px)
--space-2:  0.5rem   (8px)     --space-10: 2.5rem  (40px)
--space-3:  0.75rem  (12px)    --space-12: 3rem    (48px)
--space-4:  1rem     (16px)    --space-16: 4rem    (64px)
--space-5:  1.25rem  (20px)    --space-20: 5rem    (80px)
--space-6:  1.5rem   (24px)
```

### 4.4 Borders & Radius

```
Borders (opacity-based for consistency against any background):
  --border-subtle:   rgba(255,255,255,0.06)   Separators, cards
  --border-default:  rgba(255,255,255,0.10)   Inputs, dropzone
  --border-strong:   rgba(255,255,255,0.18)   Hover states

Radius:
  --radius-sm: 4px    Buttons, chips, inputs
  --radius-md: 6px    Cards, dropzone, questions
  --radius-lg: 8px    Login card, modals
  --radius-xl: 10px   (reserved)
```

### 4.5 Shadows

Minimal and functional. Heavier than typical light-mode shadows to register against the dark background:

```
--shadow-sm: 0 1px 2px rgba(0,0,0,0.4)
--shadow-md: 0 2px 8px rgba(0,0,0,0.5)
--shadow-lg: 0 4px 16px rgba(0,0,0,0.6)
```

### 4.6 Motion

Fast, responsive transitions. Nothing exceeds 200ms — the UI should feel immediate:

```
--transition-fast: 80ms ease     Hover, focus, color changes
--transition-base: 120ms ease    Layout shifts, border changes
--transition-slow: 200ms ease    Expand/collapse, page transitions
```

The only animation is a `pulse` keyframe on the danger timer (1s ease-in-out infinite, opacity 1 → 0.6 → 1).

### 4.7 Scrollbar

Custom WebKit scrollbar: 6px wide, transparent track, `--bg-elevated` thumb with `--text-muted` on hover. Minimal so it doesn't compete with content.

---

## 5. Component Specifications

### 5.1 FileUpload

**File:** `app/components/FileUpload.tsx`
**Style section:** `.uploadSection`, `.dropzone`, `.fileChips`, `.actionRow`

A vertically centered upload interface with three regions:

1. **Header** — "Upload course materials" title + subtitle description.
2. **Dropzone** — A bordered container that accepts drag-and-drop or click-to-browse. Border transitions to `--accent-primary` on hover; background fills with `--accent-muted` when files are being dragged over (`.active` class toggled by `isDragActive`).
3. **File chips** — Horizontally wrapping list of uploaded files. Each chip shows either an image thumbnail (via `URL.createObjectURL`) or a styled "PDF" badge. File names are truncated at 16 characters. Each chip has an × remove button.
4. **Fast mode toggle** — Checkbox for text-only extraction (skips multimodal image context).
5. **Action row** — Two buttons: "Analyze first" (secondary) and "Generate exam" (primary).

**Accepted types:** `application/pdf`, `image/png`, `image/jpeg`, `image/webp`
**Max file size:** 18 MB per file
**Max combined size:** 18 MB per request
**Max file count:** 10

### 5.2 ProgressBar

**File:** `app/components/ProgressBar.tsx`
**Style section:** `.loadingSection`, `.progressContainer`, `.progressTrack`

A centered loading indicator with:

- **Phase label** ("Analyzing" / "Generating")
- **Percentage** (monospace, accent-colored)
- **Progress track** — 4px bar, accent fill
- **Stage message** — Rotating descriptive text (e.g., "Extracting text and structure…")
- **Cancel button** — Bordered, turns red on hover

The progress percentage follows an asymptotic exponential curve:

```
pct = 95 × (1 − e^(−elapsed / timeConstant))
```

- Analyzing: `timeConstant = 15` (reaches ~63% in 15s)
- Generating: `timeConstant = 25` (reaches ~63% in 25s)
- Caps at 95% — never reaches 100% until the API response sets `completed = true`

Stage messages rotate based on progress percentage, not time, so they feel connected to actual work.

### 5.3 AnalysisView

**File:** `app/components/AnalysisView.tsx`
**Style section:** `.analysisSection`, `.cards`, `.topics`, `.generateRow`

Displays the Stage 1 analysis results in a card grid:

1. **Topics card** — Up to 5 topic rows, each with a name, a 3px progress bar (width = percentage), and a monospace percentage label. Grid layout: `minmax(80px, 1fr) 80px 36px`.
2. **Style card** — Key-value list (Format: Situational/Direct, Difficulty level) plus up to 3 style observations.
3. **Common Patterns card** — Conditional; shows if the analysis detected recurring question patterns.
4. **Generate row** — A bordered bar with a question count input (number, min 5, max 30, monospace, 48px wide) and a "Generate Exam" primary button pushed to the right with `margin-left: auto`.

Cards use `grid-template-columns: repeat(auto-fit, minmax(260px, 1fr))` — they flow from 3 columns on wide screens to 1 on mobile.

### 5.4 ExamPreview

**File:** `app/components/ExamPreview.tsx`
**Style section:** `.examSection`, `.examBar`, `.questions`, `.question`

Read-only exam display with:

- **Warning bar** — Conditional; shows if the generator couldn't hit the requested question count.
- **Exam bar** — Title, metadata (points + time), and action buttons (Share Exam, Export PDF, Take Exam).
- **Questions list** — Scrollable column, max-width 800px centered. Each question is a card with:
  - Header: question number (accent-colored) + points badge (monospace, tertiary background)
  - Question text rendered through `MathRenderer`
  - Options (if MC) rendered through `MathRenderer`
  - Collapsible solution (`<details>`) with solution text and a "Why this question?" rationale block

**Share flow:** Writes the exam document to `Firestore/exams/{docId}`, generates a `/exam/{docId}` URL, copies to clipboard. Shows "Link Copied! ✓" for 2 seconds.

### 5.5 ExamTaker

**File:** `app/components/ExamTaker.tsx`
**Style section:** `.takingSection`, `.questionNav`, `.mcqOptions`, `.selfGradeRow`, `.feedbackSection`

Interactive exam-taking interface:

- **Exam bar** — Title, score display (post-submit), timer, Submit/Back button.
- **Timer** — Monospace, three visual states:
  - Default: `--text-primary` on `--bg-tertiary`
  - Warning (≤5 min): `--warning` on amber-tinted background
  - Danger (≤1 min): `--error` on red-tinted background, pulsing animation
  - Auto-submits at 0 via `useEffect` + `autoSubmitRef` guard.
- **Question navigation** — Sticky bar of numbered buttons. Visual states: unanswered (muted), answered (accent), correct (green), partial (yellow), incorrect (red).
- **Question cards** — Same layout as ExamPreview but with interactive inputs:
  - MC: Radio button labels with accent border on selection
  - Free-response: Textarea with accent border on focus
  - Post-submit: Solution box + self-grading buttons (Correct / Partial / Incorrect) for non-MC questions
- **Accuracy Feedback section** — Post-submit panel for reporting real-exam overlap. Per-question checkboxes, optional comment inputs, an overall match score (1–5 select), and a submit button. Data writes to `Firestore/feedback`.

### 5.6 MathRenderer

**File:** `app/components/MathRenderer.tsx`

A two-component isolation pattern that prevents React's virtual DOM reconciliation from conflicting with MathJax's in-place DOM mutation:

```
MathRenderer (public)
  └── key={text}  ──►  forces unmount/remount on text change
        └── MathRendererInner (internal)
              └── useEffect: containerRef.textContent = text
                             → MathJax.typesetPromise([containerRef])
```

See [Section 7](#7-mathjax-rendering-pipeline) for the full rendering pipeline.

### 5.7 Sidebar

The sidebar is rendered inline in `page.tsx` (not a separate component). It appears when the user is authenticated and has saved exams.

- **Width:** 260px fixed, `flex-shrink: 0`
- **Background:** `--bg-secondary`
- **Items:** Each shows a title (ellipsis-truncated), question count, and last score. Active item has accent-colored title and slightly brighter background.
- **Actions:** Rename (inline input with ✓/✕ buttons) and delete (× icon, accent on hover).
- **Responsive:** Hidden entirely on ≤768px via `display: none !important`.

---

## 6. Data Flow & Communication

### 6.1 Client → API Request Pattern

Every API call follows a shared preparation/cleanup flow:

```
prepareApiCall(loadingState, fallbackState)
  ├── Store current state in preLoadingStateRef (for cancel)
  ├── Create AbortController, store in ref
  ├── Set loading state
  ├── Clear error
  ├── Convert files to base64 via FileReader
  └── Return { converted files, abort signal }

fetch(endpoint, { signal, headers: await getAuthHeaders() })
  ├── On success → finishApiCall(callback)
  │     ├── Set apiComplete = true  (triggers ProgressBar → 100%)
  │     ├── 500ms delay
  │     ├── Execute callback (set analysis/exam, save, update history)
  │     └── Set apiComplete = false
  │
  └── On error → handleApiError(err, fallbackState)
        ├── Ignore AbortError (user cancelled)
        ├── Set error message
        └── Revert to fallback state
```

### 6.2 API Routes

All API routes are Next.js Route Handlers under `app/api/`. Expensive routes authenticate first, reject oversized or malformed inputs, verify file signatures, and use Firebase Admin for trusted quota/profile writes. Production errors fail closed and avoid returning provider internals.

#### POST /api/analyze

```
Request:
  Authorization: Bearer <Firebase ID Token>
  Body: { files: FileData[], fastMode?: boolean }

Processing:
  1. verifyAuthToken() → authenticated user
  2. Rate limit check: 10/hour (free) or 50/hour (pro)
  3. processFiles() → { parts, extractedText }
  4. analyzeDocuments(parts, text) → AnalysisResult
       ├── First: gemini-4-hydrogen (ANALYSIS_SCHEMA)
       ├── Retry: one same-model retry on transient errors
       └── Fallbacks: 3.8 Flash → 3.6 Flash → 3.5 Flash-Lite → 3.1 Flash-Lite
  5. validateAnalysis() (lenient, warn-only)

Response: { success, analysis, filesProcessed }
Max duration: 60s
```

#### POST /api/generate

```
Request:
  Authorization: Bearer <Firebase ID Token>
  Body: {
    files: FileData[],
    analysis?: AnalysisResult,
    skipAnalysis?: boolean,
    fastMode?: boolean,
    options?: { numQuestions?, examTitle?, timeLimit? }
  }

Processing:
  1. verifyAuthToken() → authenticated user
  2. Transactionally reserve quota: free users limited to 2 total generations
  3. processFiles() → { parts }
  4. If skipAnalysis: run analyzeDocuments() internally first
  5. generateExam(parts, analysis, options) → { exam, validation }
       ├── First: gemini-4-hydrogen (EXAM_SCHEMA)
       ├── Retry: one same-model retry on transient errors
       └── Fallbacks: 3.8 Flash → 3.6 Flash → 3.5 Flash-Lite → 3.1 Flash-Lite
  6. validateExam() (checks structure, points, question count, answer keys)
  7. Roll back the reserved credit if generation fails

Response: { success, exam, validation, analysis }
Max duration: 300s (5 minutes)
```

#### POST /api/checkout

```
Creates a Stripe Checkout Session for subscription upgrade. Returns `503` when the complete billing configuration is absent; there is no client-side mock promotion path.
```

#### POST /api/portal

```
Creates a Stripe Customer Portal session for billing management.
```

### 6.3 File Processing Pipeline

```
Client (browser)                           Server (API Route)
─────────────────                          ──────────────────
File objects
  │
  ├── Image? → URL.createObjectURL() for preview thumbnail
  │
  └── FileReader.readAsDataURL()
        │
        └── base64 string ──► POST body ──► processFiles()
                                              │
                                              ├── PDF?
                                              │   ├── extractTextFromPDF(base64)
                                              │   │     └── pdf-parse → raw text
                                              │   │
                                              │   ├── fastMode?
                                              │   │   ├── yes → text Part only
                                              │   │   └── no  → inlineData Part
                                              │   │            (preserves diagrams)
                                              │   └── textChunks.push(extracted)
                                              │
                                              └── Image?
                                                  └── inlineData Part
                                                      (Gemini native vision)
```

### 6.4 Prompt Architecture

Prompts use a **fragment assembly** pattern borrowed from production AI agent systems:

```
BASE_PERSONA (~50 tokens)
  "You are J.E.F.F. ..."
  Priority: instructions > analysis > content

  ┌─────────────────────────────┐
  │ Analysis prompt overlay     │  ← buildAnalysisPrompt()
  │  + extracted text context   │
  └─────────────────────────────┘

  ┌─────────────────────────────┐
  │ Generation prompt overlay   │  ← buildGenerationPrompt()
  │  + style vectors            │
  │  + topic weights            │
  │  + format constraints       │
  │  + difficulty matching      │
  └─────────────────────────────┘
```

Both endpoints use Gemini's `responseSchema` (structured JSON output) to guarantee parseable results. The schemas (`ANALYSIS_SCHEMA`, `EXAM_SCHEMA`) use the current GenAI SDK `Type` enum and are enforced during token generation; runtime validation still checks product-specific invariants such as answer keys and point totals.

### 6.5 Resilience: Retry + Backup Model Routing

```
Request attempt
  │
  ├── Success → return result
  │
  └── Error?
       ├── Is retryable? (503, 429, 500, "overloaded", "rate limit")
       │    ├── first failure → wait (1000ms + random(0-500ms))
       │    │                  └── retry with same model
       │    └── retry fails → throw
       │
       └── Not retryable → throw immediately
            │
            └── Catch block in analyzeDocuments/generateExam
                 └── Try the next model in GEMINI_MODELS order
                      ├── Success → return result
                      └── Fail → throw final error to client
```

---

## 7. MathJax Rendering Pipeline

MathJax and React's reconciliation are fundamentally incompatible: React wants to own the DOM tree, while MathJax replaces text nodes with SVG elements in-place. JEFF solves this with a ref-isolation pattern.

### Loading

```
loadMathJax()
  │
  ├── Already initialized (typesetPromise exists)? → resolve immediately
  ├── Loading in progress? → return cached promise
  └── First call:
       1. Set window.MathJax config (tex delimiters, SVG font cache, no auto-typeset)
       2. Check if <script src="/tex-svg.js"> already exists → poll
       3. Otherwise: inject <script>, wait for onload
       4. Wait for MathJax.startup.promise or poll for typesetPromise
       5. Resolve with MathJax object
```

### Rendering

```
<MathRenderer text="Find $F = ma$ where..." />
  │
  └── key={text}  ← ANY text change = full unmount + fresh mount
       │
       └── MathRendererInner
            │
            └── useEffect([text]):
                 1. const mj = await loadMathJax()
                 2. containerRef.current.textContent = text
                    (bypass React's HTML compiler — write raw text directly)
                 3. await mj.typesetPromise([containerRef.current])
                    (MathJax converts $...$ to inline SVG)
                 4. On error: raw text remains visible as fallback

            render: <Tag ref={containerRef} style={{ whiteSpace: "pre-wrap" }} />
                    (empty element — all content injected via ref)
```

**Why `key={text}` matters:** Without it, React would try to reconcile the inner DOM — it would see MathJax's SVGs as "foreign" nodes and either strip them or crash. By keying on the text value, React discards the entire subtree on change and creates a fresh DOM node, which MathJax can safely own.

---

## 8. PDF Export Pipeline

**File:** `lib/pdf.ts`
**Library:** jsPDF (Helvetica only — no Unicode support)

The export generates a two-section PDF: questions (with blank answer lines for free-response) and an answer key on a new page.

### Text Processing

Because jsPDF's default Helvetica font has no Unicode or LaTeX support, all text passes through two pipelines:

1. **Math rendering** — LaTeX delimiters (`$...$`, `$$...$$`) are detected by `parseTextSegments()`. Each math segment is rendered to SVG by `MathJax.tex2svg()`, rasterized to a PNG via Canvas at 3× scale, and embedded as an inline image in the PDF at the correct baseline offset using `verticalAlignPt`.

2. **ASCII fallback** — `cleanText()` converts ~150 LaTeX commands and Unicode symbols to ASCII equivalents (e.g., `\alpha` → `"alpha"`, `×` → `"x"`, `∫` → `"integral"`). This handles any math that fails SVG rendering.

### Layout Engine

```
renderParagraph(text, fontSize, isBold, indent, lineSpacing)
  │
  ├── Parse text into segments (text vs. math)
  ├── Convert math segments to MathImage (SVG → Canvas → PNG)
  │
  └── Walk resolved segments:
       ├── Display math ($$...$$): center on page, add vertical spacing
       ├── Inline math ($...$): embed at cursor, wrap if exceeds line width
       └── Text: word-wrap with checkPageBreak() for pagination
```

---

## 9. Authentication & Authorization Flow

### Client-Side Auth

```
App mount
  │
  ├── Local development build?
  │    └── Set local-only user { uid: "local-dev-user", role: "pro" }
  │
  └── Production Firebase configured?
       ├── no  → Show configuration error (fail closed)
       └── yes → onAuthStateChanged(auth, callback)
                  │
                  ├── User signed in:
                  │    1. migrateLocalExams(uid) — one-time localStorage → Firestore
                  │    2. onSnapshot(users/{uid}) — live Firestore profile listener
                  │       └── Sets userProfile { role, generationsCount }
                  │
                  └── User signed out:
                       └── Clear userProfile, unsubscribe snapshot
```

### Server-Side Verification

```
verifyAuthToken(request)
  │
  ├── Local development request? → return local development identity
  │
  └── Extract "Bearer <token>" from Authorization header
       └── Firebase Admin verifyIdToken(token)
            └── Returns decoded UID/email or null
```

### Auth Gates

| Condition | Result |
|:---|:---|
| `isFirebaseConfigured && authLoading` | Full-screen "Loading..." |
| `isFirebaseConfigured && !user` | Login card with Google Sign-In |
| Production + `!isFirebaseConfigured` | Configuration error; APIs fail closed |

---

## 10. Persistence Layer

### Dual-Backend Storage

Every storage function (`saveExam`, `getSavedExams`, `loadExam`, `deleteExam`, `updateExamScore`, `renameExam`) checks the same condition:

```
if (isFirebaseConfigured && db && uid && uid !== "local-dev-user")
  → Firestore: users/{uid}/exams/{examId}
else
  → localStorage key: "jeff-exam-history" (max 20 entries, LIFO)
```

### Firestore Data Model

```
users/
  {uid}/
    ├── role: "free" | "pro"
    ├── generationsCount: number
    ├── stripeCustomerId?: string
    ├── analysisTimestamps: number[]  (for hourly rate limiting)
    └── exams/
         {examId}/
           ├── id: string
           ├── title: string
           ├── date: ISO string
           ├── questionCount: number
           ├── totalPoints: number
           ├── timeLimit: string
           ├── exam: GeneratedExam  (full exam JSON)
           └── lastScore?: { correct, partial, total }

exams/
  {docId}/               (shared exams — public read)
    ├── exam: GeneratedExam
    └── createdAt: ISO string

feedback/
  {autoId}/              (accuracy reports)
    ├── examId: string
    ├── title: string
    ├── timestamp: ISO string
    ├── overallScore: 1-5
    └── questionOverlaps: [{ questionNumber, overlapped, comment }]
```

### Migration

On first sign-in, `migrateLocalExams(uid)` copies all localStorage exams to Firestore and clears localStorage if all writes succeed. This ensures no data loss during the local → cloud transition.

---

## 11. Monetization UI

The paywall UI is gated by `NEXT_PUBLIC_BILLING_ENABLED=true`. Server billing and quota enforcement additionally require the Stripe secret key, price ID, and webhook secret; incomplete configuration stays disabled.

### States

| User State | UI |
|:---|:---|
| Free, 0 generations | Normal upload view |
| Free, 1 generation | Upgrade bar: "1 of 2 free generations used" |
| Free, 2+ generations | Full paywall: lock icon, feature list, "Upgrade to Pro" CTA |
| Pro | Normal upload view + "PRO" badge + "Billing" button in header |

### Checkout Flow

```
Client: handleSubscribe()
  → POST /api/checkout
    → Server: Create Stripe Customer (if new)
    → Server: Create Checkout Session (subscription mode)
    → Return { url }
  → Client: window.location.href = url (redirect to Stripe)
  → Stripe redirects back with ?checkout_status=success
  → Webhook updates user role to "pro" in Firestore
```

There is no mock checkout that mutates a user role. Development billing should use Stripe test mode and signed test webhooks.

---

## 12. Responsive Behavior

### Breakpoints

| Breakpoint | Target | Key Changes |
|:---|:---|:---|
| `> 768px` | Desktop | Sidebar visible, multi-column card grid, horizontal action rows |
| `≤ 768px` | Tablet | Sidebar hidden, single-column cards, full-width generate button, stacked exam bar |
| `≤ 480px` | Phone | Smaller title (1.25rem), stacked action buttons (full-width), compact question nav (28×28px), reduced padding throughout |

### Layout Strategy

- **Desktop:** `flex` row — sidebar (260px fixed) + main (flex: 1). Cards grid with `auto-fit, minmax(260px, 1fr)`.
- **Tablet:** Sidebar removed via `display: none !important`. Main content uses full viewport width. Cards stack to single column.
- **Phone:** Further size reductions. Action buttons stack vertically at full width. Timer and nav buttons shrink. Login card and paywall reduce padding.

---

## 13. File Map

```
Jeff.ai/
├── app/
│   ├── api/
│   │   ├── analyze/route.ts        Stage 1 API: topic/style extraction
│   │   ├── generate/route.ts       Stage 2 API: exam generation
│   │   ├── checkout/route.ts       Stripe Checkout session creation
│   │   ├── portal/route.ts         Stripe Customer Portal
│   │   └── webhooks/stripe/        Stripe webhook handler
│   │
│   ├── components/
│   │   ├── AnalysisView.tsx        Analysis results display (cards + generate)
│   │   ├── ExamPreview.tsx         Read-only exam display + share/export
│   │   ├── ExamTaker.tsx           Interactive exam-taking + grading + feedback
│   │   ├── FileUpload.tsx          Upload zone + file chips + actions
│   │   ├── MathRenderer.tsx        DOM-isolated MathJax LaTeX renderer
│   │   └── ProgressBar.tsx         Asymptotic progress animation
│   │
│   ├── exam/[id]/page.tsx          Shared exam viewer (public route)
│   ├── globals.css                 Design system tokens + base reset
│   ├── layout.tsx                  Root layout + metadata
│   ├── page.module.css             All component styles (1741 lines)
│   ├── page.tsx                    Main state machine coordinator (895 lines)
│   └── types.ts                    AppState, FileData, UploadedFile, UserAnswer
│
├── lib/
│   ├── gemini/
│   │   ├── client.ts               Gemini API client, retry logic, file processing
│   │   ├── prompts.ts              Persona + prompt fragments + JSON schemas
│   │   └── validation.ts           Analysis/exam structural validation
│   │
│   ├── auth-verify.ts              Server-side Firebase token verification
│   ├── firebase-admin.ts           Privileged server-side Firebase access
│   ├── firebase.ts                 Firebase app/auth/Firestore initialization
│   ├── pdf.ts                      PDF text extraction + jsPDF export pipeline
│   ├── request-validation.ts       API payload and file-signature validation
│   ├── upload-limits.ts            Shared client/server upload constraints
│   ├── storage.ts                  Dual-backend persistence (localStorage + Firestore)
│   └── stripe.ts                   Stripe SDK initialization
│
├── public/
│   ├── tex-svg.js                  Self-hosted MathJax SVG bundle (2.1 MB)
│   ├── logo_indigo_sq.png          App icon / favicon
│   └── ...                         Brand assets
│
├── .env.example                    Required environment variables
├── apphosting.yaml                 Firebase App Hosting config
├── firebase.json                   Firebase project config
├── firestore.rules                 Firestore client authorization boundary
├── next.config.ts                  Next.js configuration
├── package.json                    Dependencies and scripts
└── tsconfig.json                   TypeScript configuration
```
