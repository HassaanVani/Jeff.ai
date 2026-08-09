import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import results from "@/benchmarks/results.json";
import rubric from "@/benchmarks/rubric.json";
import developmentSnapshot from "@/benchmarks/v2/development-snapshot.json";
import styles from "./benchmark.module.css";

export const metadata: Metadata = {
  title: "JEFF benchmark | Benchmark 002 in progress",
  description: "The active blinded evaluation protocol for JEFF, plus the archived Benchmark 001 pilot.",
};

const scoreByCandidate = Object.fromEntries(
  results.scores.map((entry) => [entry.candidate, entry]),
);

const comparisonRows = rubric.criteria.map((criterion) => ({
  label: criterion.label,
  max: criterion.maxPoints,
  chatgpt: scoreByCandidate["Generic ChatGPT agent"].breakdown[criterion.id as keyof typeof scoreByCandidate.JEFF.breakdown],
  jeff: scoreByCandidate.JEFF.breakdown[criterion.id as keyof typeof scoreByCandidate.JEFF.breakdown],
  gemini: scoreByCandidate["Generic Gemini"].breakdown[criterion.id as keyof typeof scoreByCandidate.JEFF.breakdown],
}));

export default function BenchmarkPage() {
  return (
    <main className={styles.page}>
      <nav className={styles.nav} aria-label="Benchmark navigation">
        <Link href="/" className={styles.brand}>
          <Image src="/logo_indigo_sq.png" alt="" width={26} height={26} />
          <span>JEFF</span>
        </Link>
        <span className={styles.issue}>Benchmark 002 / collecting evidence</span>
        <div className={styles.navLinks}>
          <a href="#method">Method</a>
          <Link href="/">Open JEFF ↗</Link>
        </div>
      </nav>

      <aside className={styles.reassessmentNotice}>
        <span>Active protocol</span>
        <p>
          Benchmark 002 has completed its first five-course generation pass with {developmentSnapshot.coreArtifacts} core outputs
          and {developmentSnapshot.supplementalArtifacts} local Accounting supplements. Scoring stays hidden until repeated runs,
          both fairness tracks, and independent grading are complete.
        </p>
      </aside>

      <header className={styles.hero}>
        <div className={styles.heroTitle}>
          <p className={styles.label}>Physics 120 / archived pilot</p>
          <h1>Benchmark 001 is not a verdict.</h1>
        </div>
        <div className={styles.heroAside}>
          <p>
            We gave three systems the same review packet, kept a separate instructor exam hidden,
            and graded the outputs under anonymous labels.
          </p>
          <p>
            Generic ChatGPT scored 95. JEFF scored 91. Generic Gemini scored 87.
            A later audit found that the task shape, prompt parity, and single-grader design made those gaps inconclusive.
          </p>
          <Link href="/" className={styles.textLink}>Build a practice exam ↗</Link>
        </div>
      </header>

      <dl className={styles.metrics}>
        <div><dt>Historical JEFF score</dt><dd>91<span>/100</span></dd></div>
        <div><dt>Reported lift</dt><dd className={styles.accent}>+4<span> points</span></dd></div>
        <div><dt>Held-out exam</dt><dd>23<span> questions</span></dd></div>
        <div><dt>Status</dt><dd>Retired<span> pilot</span></dd></div>
      </dl>

      <section className={styles.section} aria-labelledby="results-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>01</p>
          <div>
            <h2 id="results-title">Archived results</h2>
            <p>One run, one grader, one course. Preserved for transparency, not as a current ranking.</p>
          </div>
        </header>

        <div className={styles.ranking}>
          {results.scores.map((entry) => (
            <article key={entry.candidate} className={entry.candidate === "JEFF" ? styles.jeffRow : undefined}>
              <span className={styles.rank}>0{entry.rank}</span>
              <div className={styles.candidate}>
                <h3>{entry.candidate}</h3>
                <span>Candidate {entry.blindLabel}</span>
              </div>
              <p className={styles.resultNote}>
                {entry.candidate === "Generic ChatGPT agent" && "Most reliable solutions and the closest instructor voice in this run."}
                {entry.candidate === "JEFF" && "Better than one-shot Gemini, with one source-compliance deduction."}
                {entry.candidate === "Generic Gemini" && "Complete topic coverage, with two material solution errors."}
              </p>
              <p className={styles.resultScore}>{entry.score}<span>/100</span></p>
            </article>
          ))}
        </div>

        <div className={styles.finding}>
          <p className={styles.label}>Reassessment</p>
          <p>The old design cannot distinguish a real product lift from prompt, sampling, and grader effects. Benchmark 002 must rerun the comparison.</p>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="breakdown-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>02</p>
          <div>
            <h2 id="breakdown-title">Score detail</h2>
            <p>Coverage was nearly identical. Reliability and instructor fit created the separation.</p>
          </div>
        </header>

        <div className={styles.tableWrap}>
          <table className={styles.scoreTable}>
            <thead>
              <tr>
                <th scope="col">Criterion</th>
                <th scope="col">Max</th>
                <th scope="col">ChatGPT</th>
                <th scope="col" className={styles.jeffColumn}>JEFF</th>
                <th scope="col">Gemini</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  <td>{row.max}</td>
                  <td>{row.chatgpt}</td>
                  <td className={styles.jeffColumn}>{row.jeff}</td>
                  <td>{row.gemini}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row">Total</th><td>100</td><td>95</td><td className={styles.jeffColumn}>91</td><td>87</td></tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section id="method" className={styles.section} aria-labelledby="method-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>03</p>
          <div>
            <h2 id="method-title">Method</h2>
            <p>The target exam never entered a generation prompt.</p>
          </div>
        </header>

        <ol className={styles.methodList}>
          <li><span>01</span><h3>Source</h3><p>Eight instructor review problems formed the common input.</p></li>
          <li><span>02</span><h3>Target</h3><p>A separate 23-question practice final stayed hidden from every generator.</p></li>
          <li><span>03</span><h3>Task</h3><p>Each system produced eight free-response questions, 100 points, and worked solutions.</p></li>
          <li><span>04</span><h3>Blind</h3><p>Outputs became Cedar, Quartz, and Orbit before grading against the frozen rubric.</p></li>
          <li><span>05</span><h3>Reveal</h3><p>The score file was saved first. The identity key was opened afterward.</p></li>
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="limits-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>04</p>
          <div>
            <h2 id="limits-title">What this does not prove</h2>
            <p>The result is small and the evaluator is not neutral.</p>
          </div>
        </header>

        <div className={styles.biasNote}>
          <p className={styles.label}>Evaluator-family bias</p>
          <h3>The grader was also GPT-family.</h3>
          <p>
            A GPT-family Codex agent may prefer the wording and solution rhythm of a ChatGPT-family candidate.
            Anonymous labels hide identity. They do not erase taste. Removing the 15-point voice category leaves
            scores of 81/85, 78/85, and 75/85, but a single judge still cannot settle a four-point gap.
          </p>
        </div>

        <ul className={styles.limitList}>
          {results.limitations
            .filter((item) => !item.startsWith("The single grader"))
            .map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="next-title">
        <header className={styles.sectionHeader}>
          <p className={styles.sectionIndex}>05</p>
          <div>
            <h2 id="next-title">Benchmark 002</h2>
            <p>The protocol is active. Evidence collection is the remaining work.</p>
          </div>
        </header>

        <div className={styles.nextList}>
          <p><span>{developmentSnapshot.datasets}</span> course packets generated</p>
          <p><span>{developmentSnapshot.coreArtifacts}</span> JEFF and Gemini outputs</p>
          <p><span>{developmentSnapshot.supplementalArtifacts}</span> local Accounting outputs</p>
          <p><span>0</span> results promoted to ranking</p>
        </div>
      </section>

      <section className={styles.close}>
        <p className={styles.label}>Current status</p>
        <h2>The first pass is generated. The ranking is not.</h2>
        <p>Benchmark 002 stays unpublished until its repeat, fairness-track, and independent-grading gates all pass.</p>
        <Link href="/" className={styles.textLink}>Open JEFF ↗</Link>
      </section>

      <footer className={styles.footer}>
        <span>JEFF / Joint Exam Forecasting Framework</span>
        <span>{results.benchmarkId}</span>
      </footer>
    </main>
  );
}
