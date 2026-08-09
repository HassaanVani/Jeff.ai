import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import results from "@/benchmarks/results.json";
import developmentSnapshot from "@/benchmarks/v2/development-snapshot.json";
import styles from "./benchmark.module.css";

export const metadata: Metadata = {
  title: "How JEFF is tested | Benchmark 002",
  description: "A transparent look at how JEFF compares practice exams against complete held-out assessments.",
};

const benefits = [
  ["Share in one step", "Send a saved exam to classmates with a durable link."],
  ["Hide every answer", "Solutions stay collapsed until you decide to check your work."],
  ["Print a clean copy", "Export a complete, print-ready PDF with questions and worked solutions."],
  ["Practice like a test", "Use a timer, enter answers, and automatically grade multiple-choice questions."],
  ["Control the forecast", "Set question count, topic structure, multi-step expectations, and instructor context."],
  ["Keep what you make", "Return to saved practice exams instead of losing a useful generation in chat history."],
];

const courses = [
  ["Financial Accounting", "JEFF + Gemini + 2 local models"],
  ["Design and Analysis of Algorithms", "JEFF + Gemini"],
  ["Single Variable Calculus", "JEFF + Gemini"],
  ["Principles of Chemical Science", "JEFF + Gemini"],
  ["Principles of Microeconomics", "JEFF + Gemini"],
];

const process = [
  ["Source", "Give every candidate the same notes, prior assessments, and explicit exam constraints."],
  ["Generate", "Record model identity, settings, token usage, failures, and the untouched output."],
  ["Blind", "Replace system names with randomized labels before any grader sees an exam."],
  ["Grade", "Compare against the complete held-out exam with a frozen seven-part rubric."],
  ["Reveal", "Open the identity key only after independent grade files have been validated."],
];

export default function BenchmarkPage() {
  return (
    <main className={styles.page}>
      <nav className={styles.nav} aria-label="Benchmark navigation">
        <Link href="/" className={styles.brand}>
          <Image src="/logo_indigo_sq.png" alt="" width={28} height={28} />
          <span>JEFF</span>
        </Link>
        <div className={styles.navLinks}>
          <a href="#benefits">What you get</a>
          <a href="#evidence">Evidence</a>
          <a href="#method">Method</a>
        </div>
        <Link href="/" className={styles.openLink}>
          <span>Make an exam</span>
          <span aria-hidden="true">↗</span>
        </Link>
      </nav>

      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}>Benchmark 002 / development evidence</p>
          <h1>Practice that behaves like the test.</h1>
        </div>
        <div className={styles.heroAside}>
          <p>
            A generated question is only the beginning. JEFF turns course materials into a practice exam you can take,
            check, save, print, and share.
          </p>
          <p>
            This benchmark asks a narrower question: does JEFF also produce exams that fit the instructor better than
            a direct model request?
          </p>
        </div>
      </header>

      <dl className={styles.metrics} aria-label="Benchmark 002 collection status">
        <div><dt>Course packets</dt><dd>{developmentSnapshot.datasets}</dd></div>
        <div><dt>Core outputs</dt><dd>{developmentSnapshot.coreArtifacts}</dd></div>
        <div><dt>Blind grades</dt><dd>{developmentSnapshot.blindGradesCollected} / {developmentSnapshot.blindGradesRequired}</dd></div>
        <div><dt>Published ranking</dt><dd className={styles.pending}>Not yet</dd></div>
      </dl>

      <section id="benefits" className={styles.section} aria-labelledby="benefits-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>01</p>
          <div>
            <p className={styles.eyebrow}>The product around the model</p>
            <h2 id="benefits-title">What JEFF gives you</h2>
            <p>A usable exam workflow, not a block of generated text.</p>
          </div>
        </header>

        <ul className={styles.checklist}>
          {benefits.map(([title, description]) => (
            <li key={title}>
              <span className={styles.check} aria-hidden="true">✓</span>
              <div><h3>{title}</h3><p>{description}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <section id="evidence" className={styles.section} aria-labelledby="evidence-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>02</p>
          <div>
            <p className={styles.eyebrow}>Active evidence</p>
            <h2 id="evidence-title">Five courses. No victory lap.</h2>
            <p>The first product-default generation and blinded grading passes are complete. They have not been promoted into a ranking.</p>
          </div>
        </header>

        <div className={styles.courseList}>
          {courses.map(([course, candidates], index) => (
            <div key={course} className={styles.courseRow}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <h3>{course}</h3>
              <p>{candidates}</p>
              <strong>Generated</strong>
            </div>
          ))}
        </div>

        <aside className={styles.callout}>
          <p className={styles.eyebrow}>Why no ranking?</p>
          <p>
            One sample and one grader can flatter or punish any system. Benchmark 002 requires repeated runs, an
            equal-budget track, and three independent graders from at least two model families before publishing a ranking.
          </p>
        </aside>
      </section>

      <section id="method" className={styles.section} aria-labelledby="method-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>03</p>
          <div>
            <p className={styles.eyebrow}>Fail-closed evaluation</p>
            <h2 id="method-title">The identity key opened last.</h2>
            <p>The first scores were saved and validated before candidate names were revealed.</p>
          </div>
        </header>

        <ol className={styles.processList}>
          {process.map(([title, description], index) => (
            <li key={title}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>

        <div className={styles.rubricStrip} aria-label="Frozen grading rubric">
          <span>Topic fit</span>
          <span>Format fit</span>
          <span>Difficulty</span>
          <span>Instructor style</span>
          <span>Correctness</span>
          <span>Originality</span>
          <span>Grounding</span>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="limits-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>04</p>
          <div>
            <p className={styles.eyebrow}>Current limits</p>
            <h2 id="limits-title">Honest evidence takes longer.</h2>
          </div>
        </header>

        <div className={styles.limitGrid}>
          {developmentSnapshot.limitations.slice(0, 3).map((limitation) => <p key={limitation}>{limitation}</p>)}
        </div>
      </section>

      <section className={`${styles.section} ${styles.archive}`} aria-labelledby="archive-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>05</p>
          <div>
            <p className={styles.eyebrow}>Archived pilot / Physics 120</p>
            <h2 id="archive-title">The first result was not a verdict.</h2>
            <p>One course, one run, and one GPT-family grader made the old ranking too fragile to market as proof.</p>
          </div>
        </header>

        <div className={styles.archiveScores}>
          {results.scores.map((entry) => (
            <div key={entry.candidate}>
              <span>{entry.candidate}</span>
              <strong>{entry.score}<small>/100</small></strong>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.close}>
        <p className={styles.eyebrow}>Try the workflow</p>
        <h2>Bring the materials. Leave with an exam.</h2>
        <Link href="/" className={styles.primaryLink}>
          <span>Make a practice exam</span>
          <span aria-hidden="true">↗</span>
        </Link>
      </section>

      <footer className={styles.footer}>
        <span>JEFF / Joint Exam Forecasting Framework</span>
        <span>Benchmark 002 / evidence in progress</span>
      </footer>
    </main>
  );
}
