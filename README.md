# JEFF — Joint Exam Forecasting Framework

Upload your course materials (past exams, notes, textbook pages) and JEFF generates AI-powered practice exams that match your instructor's style, difficulty, and topic distribution.

## How It Works

1. **Upload** — Drop in PDFs or images of past exams and study materials
2. **Analyze** — JEFF identifies topic distribution, question styles, difficulty levels, and instructor tendencies
3. **Generate** — A practice exam is produced that mirrors the originals in length, complexity, and format
4. **Take** — Complete the exam with a built-in timer, auto-graded MCQs, and self-grading for free response
5. **Export** — Download as a formatted PDF with an answer key

## Tech Stack

- **Frontend**: Next.js 16 + React 19, TypeScript
- **AI**: Gemini 2.5 Flash (primary), Gemini 2.5 Pro (backup) via Google Generative AI SDK
- **Math Rendering**: MathJax 3 (SVG output, LaTeX input)
- **PDF**: jsPDF for export, pdf-parse for intake
- **Storage**: localStorage (migrating to Firestore)

## Setup

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Add your GEMINI_API_KEY to .env

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Required | Description |
|:---|:---|:---|
| `GEMINI_API_KEY` | Yes | Google AI Studio API key |

## License

Proprietary — all rights reserved.
