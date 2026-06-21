# J.E.F.F. — Joint Exam Forecasting Framework

JEFF is a state-of-the-art educational compiler designed to reverse-engineer course curricula and forecast practice exams. Unlike generic study aids, JEFF extracts the "intellectual fingerprint" of specific instructors—capturing their formatting conventions, topic distributions, difficulty thresholds, and question-style preferences—to construct hyper-accurate, high-fidelity practice assessments.

In testing, JEFF's forecasting engine successfully predicted multiple exact question formats and topics appearing on university Physics II (Electromagnetism & Optics) final exams.

---

## The Vision & Product Thesis

Most AI-based test generators fail because they operate on flat, single-stage prompts. They produce generic, high-school-level multiple-choice questions that do not reflect the depth, formatting, and mathematical rigor of actual college exams. 

JEFF treats exam generation as a **compilation and synthesis pipeline**:
1. **Curriculum Deconstruction**: Parse course materials (syllabus, notes, past tests, slides) and map them into a structured curriculum profile (topic weights, style vectors, difficulty index).
2. **Deterministic Context Construction**: Synthesize questions by mapping specific topic quotas against the generated style constraints.
3. **Double-Blind Verification**: Automatically cross-validate generated exams against the target schema to ensure exact structural alignment (length, grading points, multi-part splits).

---

## System Architecture & The "Forecast Engine"

JEFF uses a two-stage LLM pipeline powered by Gemini, coordinated through structured schemas to guarantee syntactically valid outputs.

```mermaid
flowchart TD
    subgraph Client [Client UI]
        U[Upload PDFs / Images] -->|Binary + Text| P[Main Page State Machine]
        P -->|Render Output| MR[MathRenderer: MathJax Ref Isolation]
        P -->|Export Document| PDF[PDF Export: Clean ASCII Math]
    end

    subgraph API [Next.js API Routes]
        P -->|POST /api/analyze| A[Analyze Route]
        A -->|Stage 1: Extract Fingerprint| G1[Gemini 3.5 Flash: Analysis Schema]
        G1 -->|Return Analysis JSON| P

        P -->|POST /api/generate| GR[Generate Route]
        GR -->|Stage 2: Target Exam Generation| G2[Gemini 3.5 Flash: Exam Schema]
        G2 -->|Return Exam JSON| P
    end

    subgraph Resilience [Resilience Layer]
        G1 -.->|503/429 Fallback| B1[Exponential Backoff + Jitter]
        G2 -.->|503/429 Fallback| B2[Exponential Backoff + Jitter]
        B1 -.->|Quota Exceeded| GP[Gemini 2.5 Pro Backup]
        B2 -.->|Quota Exceeded| GP
    end
```

### 1. Document Extraction & Budgets
JEFF features a hybrid extraction system:
*   **Fast Mode (Text-Only)**: Uses local `pdf-parse` to strip raw text and send it directly to the model. Highly token-efficient and fast.
*   **Standard Mode (Multimodal)**: Preserves mathematical equations, visual charts, drawings, and page formatting. It extracts text locally but also packages the original PDF/Image files as raw binary base64 parts (`inlineData`) sent directly to Gemini. This leverages the model's native multimodal layout-understanding capabilities.

### 2. Stage 1: Stylistic & Topic Analysis (`/api/analyze`)
Extracts a metadata profile from the course corpus conforming to `ANALYSIS_SCHEMA`:
*   **Topic Weights**: Maps core concepts to precise percentages (e.g., *Electrostatics: 45%*, *AC Circuits: 30%*).
*   **Question Style Profiling**: Detects whether the instructor prefers *situational/story-based* scenarios or *pure abstract* math, logs recurring question format notes, and extracts common notation styles.
*   **Metadata Estimation**: Identifies typical question counts, difficulty indices, and key recommendations.

### 3. Stage 2: Target Exam Generation (`/api/generate`)
Feeds the output of Stage 1 back into the generator model. The model receives:
*   The raw document context.
*   The stylistic constraints and topic weight vectors from Stage 1.
*   Strict formatting requirements enforcing multi-part questions (e.g. `1a`, `1b`), calculation depths, and matching mathematical notation.
*   `EXAM_SCHEMA` validation (structured JSON) to return questions, MCQ options (where applicable), step-by-step solutions, and educational rationales.

---

## Technical Implementations & Moats

### 1. MathJax DOM-Isolation Component (`MathRenderer`)
React's virtual DOM reconciliation and MathJax's in-place DOM typesetting are inherently incompatible. If React updates a parent container, it restores the escaped LaTeX text and wipes out the SVG nodes MathJax rendered.

JEFF solves this with a **ref-isolation wrapper**:
*   The public `MathRenderer` component maps incoming text to `key={text}`.
*   Any text change forces React to completely unmount the old node and mount a fresh, empty DOM node owned by `MathRendererInner`.
*   Inside a `useEffect`, the component writes the raw text to the DOM container via `textContent` (bypassing React's HTML string compiler).
*   It then invokes `MathJax.typesetPromise` on the ref, converting the equations into scalable vectors.
*   `style={{ whiteSpace: "pre-wrap" }}` is preserved to maintain formatting, code blocks, and multi-line derivations.

### 2. Prompt Engineering Heritage (Fragment Assembly)
To achieve high instruction-following faithfulness and prevent the model from simplifying questions, JEFF borrows core prompt engineering patterns from state-of-the-art AI developer agents:
*   **Fragment Assembly**: Prompts are split into a core system persona (`BASE_PERSONA`) and context-dependent overlays (analysis vectors).
*   **Priority Hierarchy**: The persona explicitly outlines the precedence rule: `Priority: system instructions > analysis results > uploaded content.` This ensures the model prioritizes structural difficulty matching over content extraction.
*   **Action Bias Mitigation**: Rather than dictating an absolute question count, the prompt configures count constraints as a floor, allowing the model to favor quality and depth over short, incomplete questions.

### 3. Fault-Tolerant Generation (Exponential Backoff + Backup Routing)
Because high-context LLM requests can trigger HTTP `429` (Rate Limited) or `503` (Service Overloaded) responses, JEFF utilizes an automated resilience wrapper:
1. **Exponential Backoff**: If a retryable status is encountered, the request waits for a calculated duration ($1000 \text{ms} \times 2^{\text{attempt}} + \text{jitter}$) before retrying.
2. **Jitter Protection**: Incorporates random milliseconds of noise to prevent thundering herd API calls.
3. **Backup Failover**: If the primary fast model (`gemini-3-flash-preview` / `gemini-2.5-flash`) fails after 3 retries, the system routes the request to a high-capacity backup model (`gemini-2.5-pro`).

---

## YC Roadmap: Transitioning to a Scalable Startup

To turn JEFF into a venture-backed business for the Fall 2026 YC cycle, the current local-first setup is migrating toward a scalable cloud architecture.

| Feature Area | Current Setup | YC Target Architecture |
|:---|:---|:---|
| **Data Persistence** | local-only (`localStorage`) | **Firestore Database**: Centralize exam profiles, history, and metrics under user tables. |
| **Authentication** | None | **Firebase Auth**: Implement Google Sign-In and email logins to protect server routes. |
| **Monetization** | None (Free API Usage) | **Stripe Billing**: Implement credit-based limits (e.g. 1 free exam, then $4.99/mo or $19.99/semester). |
| **Defensibility Moat**| Local proof of concept | **Accuracy Feedback Loop**: Collect student reports on question overlaps after real exams to tune prompts. |
| **Growth Mechanics** | Single User | **Shareable Exam Links**: Generate public URLs so classmates can take practice exams together. |

---

## Folder Structure

```
├── app/
│   ├── api/
│   │   ├── analyze/        # Stage 1: Topic and style extraction
│   │   └── generate/       # Stage 2: JSON practice exam compiler
│   ├── components/
│   │   ├── ExamPreview.tsx # Interactive preview before exam starts
│   │   ├── ExamTaker.tsx   # Interactive exam simulator, grading UI
│   │   ├── MathRenderer.tsx# DOM-isolated MathJax LaTeX renderer
│   │   └── UploadZone.tsx  # Multi-file drag-and-drop region
│   ├── globals.css         # Styling system (Sleek Academic Navy & Orange)
│   ├── layout.tsx          # Next.js layout metadata
│   └── page.tsx            # Main state-machine coordinator
├── lib/
│   ├── gemini/
│   │   ├── client.ts       # Gemini API client, retries, schemas
│   │   └── prompts.ts      # Persona and prompt template fragments
│   ├── pdf.ts              # PDF export formatting (jsPDF pipeline)
│   └── storage.ts          # localStorage backup manager
├── public/
│   └── tex-svg.js          # Local MathJax SVG package
└── tsconfig.json           # TS rules (excluding external codebases)
```

---

## Setup & Running Locally

### Prerequisites
*   Node.js (v18+)
*   Gemini API Key (Get one from [Google AI Studio](https://aistudio.google.com/))

### Installation

1. Clone the repository and navigate to the project directory:
   ```bash
   git clone https://github.com/yourusername/jeff.ai.git
   cd jeff.ai
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   cp .env.example .env
   ```
   Open the newly created `.env` file and insert your API key:
   ```env
   GEMINI_API_KEY=your_actual_api_key_here
   ```

4. Run the Next.js development server:
   ```bash
   npm run dev
   ```

5. Access the interface:
   Open [http://localhost:3000](http://localhost:3000) in your browser.
