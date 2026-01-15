import styles from "./page.module.css";
import Link from "next/link";

export default function Home() {
  return (
    <main className={styles.main}>
      {/* Navigation */}
      <nav className={styles.nav}>
        <div className={styles.navLeft}>
          <span className={styles.logoMark}>J</span>
          <span className={styles.logoText}>JEFF</span>
        </div>
        <Link href="/app" className={styles.navLink}>
          Open App →
        </Link>
      </nav>

      {/* Hero Section */}
      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <div className={styles.tagline}>Exam Forecasting Framework</div>
          <h1 className={styles.title}>
            Practice exams that<br />
            <span className={styles.highlight}>match your professor</span>
          </h1>
          <p className={styles.subtitle}>
            Upload notes and past exams. JEFF analyzes patterns, predicts what&apos;s
            coming, and generates isomorphic practice tests with full solutions.
          </p>
          <div className={styles.heroActions}>
            <Link href="/app" className={styles.primaryBtn}>
              Start analyzing
            </Link>
            <a href="#how" className={styles.secondaryBtn}>
              How it works
            </a>
          </div>
        </div>

        <div className={styles.heroGraphic}>
          <div className={styles.graphicCard}>
            <div className={styles.cardInner}>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>Topics detected</span>
                <span className={styles.statValue}>7</span>
              </div>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>Question patterns</span>
                <span className={styles.statValue}>12</span>
              </div>
              <div className={styles.statRow}>
                <span className={styles.statLabel}>Predicted accuracy</span>
                <span className={styles.statHighlight}>94%</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className={styles.process}>
        <h2 className={styles.sectionTitle}>How JEFF works</h2>
        <div className={styles.steps}>
          <div className={styles.step}>
            <div className={styles.stepNumber}>1</div>
            <h3>Upload materials</h3>
            <p>
              Drag in your notes, past exams, or photos of handwritten content.
              JEFF processes PDFs and images.
            </p>
          </div>
          <div className={styles.stepDivider} />
          <div className={styles.step}>
            <div className={styles.stepNumber}>2</div>
            <h3>Analyze patterns</h3>
            <p>
              Gemini 2.5 Pro extracts topic distribution, question styles,
              and instructor tendencies from your materials.
            </p>
          </div>
          <div className={styles.stepDivider} />
          <div className={styles.step}>
            <div className={styles.stepNumber}>3</div>
            <h3>Generate exam</h3>
            <p>
              Get a practice test that mirrors the real thing—same format,
              difficulty, and style with step-by-step solutions.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className={styles.features}>
        <div className={styles.featureGrid}>
          <div className={styles.feature}>
            <div className={styles.featureIcon}>⚡</div>
            <h3>Multimodal input</h3>
            <p>PDFs, images, handwritten notes—all processed together as one dataset.</p>
          </div>
          <div className={styles.feature}>
            <div className={styles.featureIcon}>🎯</div>
            <h3>Style matching</h3>
            <p>Detects if questions are wordy, calculus-heavy, or have sig fig requirements.</p>
          </div>
          <div className={styles.feature}>
            <div className={styles.featureIcon}>💡</div>
            <h3>Rationalized answers</h3>
            <p>Every question explains why JEFF predicted that topic would appear.</p>
          </div>
          <div className={styles.feature}>
            <div className={styles.featureIcon}>📄</div>
            <h3>Dual-pane output</h3>
            <p>View the clean exam and full solution key side by side.</p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className={styles.cta}>
        <div className={styles.ctaContent}>
          <h2>Ready to study smarter?</h2>
          <p>Upload your first batch of materials and see what JEFF predicts.</p>
          <Link href="/app" className={styles.primaryBtn}>
            Get started free
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className={styles.footer}>
        <p>JEFF • Built with Gemini 2.5 Pro</p>
      </footer>
    </main>
  );
}
