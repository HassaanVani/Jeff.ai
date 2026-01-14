import styles from "./page.module.css";
import Link from "next/link";

export default function Home() {
  return (
    <main className={styles.main}>
      {/* Hero Section */}
      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <div className={styles.badge}>AI-Powered Exam Forecasting</div>
          <h1 className={styles.title}>
            Study Smarter with{" "}
            <span className={styles.highlight}>J.E.F.F.</span>
          </h1>
          <p className={styles.subtitle}>
            Joint Exam Forecasting Framework. Upload your course materials and
            receive a synthetic practice exam that matches your instructor&apos;s
            style, format, and difficulty.
          </p>
          <div className={styles.cta}>
            <Link href="/app" className={styles.primaryBtn}>
              Get Started
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </Link>
          </div>
        </div>

        <div className={styles.heroVisual}>
          <div className={styles.mockupCard}>
            <div className={styles.mockupHeader}>
              <span className={styles.dot} style={{ background: "#ef4444" }} />
              <span className={styles.dot} style={{ background: "#f59e0b" }} />
              <span className={styles.dot} style={{ background: "#22c55e" }} />
            </div>
            <div className={styles.mockupContent}>
              <div className={styles.mockupLine} style={{ width: "60%" }} />
              <div className={styles.mockupLine} style={{ width: "80%" }} />
              <div className={styles.mockupLine} style={{ width: "45%" }} />
              <div className={styles.mockupChart}>
                <div className={styles.bar} style={{ height: "70%" }} />
                <div className={styles.bar} style={{ height: "30%" }} />
                <div className={styles.bar} style={{ height: "50%" }} />
                <div className={styles.bar} style={{ height: "90%" }} />
                <div className={styles.bar} style={{ height: "40%" }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className={styles.features}>
        <h2 className={styles.sectionTitle}>How It Works</h2>
        <div className={styles.featureGrid}>
          <div className={styles.feature}>
            <div className={styles.featureIcon}>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </div>
            <h3>Upload Materials</h3>
            <p>
              Drag and drop your notes, past exams, and study guides. JEFF
              accepts PDFs and images — up to 30 files at once.
            </p>
          </div>

          <div className={styles.feature}>
            <div className={styles.featureIcon}>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>
            <h3>Deep Analysis</h3>
            <p>
              Gemini 2.5 Pro extracts topic distributions, question patterns,
              instructor traps, and difficulty curves from your materials.
            </p>
          </div>

          <div className={styles.feature}>
            <div className={styles.featureIcon}>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <h3>Isomorphic Exams</h3>
            <p>
              Get a new practice exam that feels identical to the real thing —
              same format, style, and difficulty, but with fresh questions.
            </p>
          </div>

          <div className={styles.feature}>
            <div className={styles.featureIcon}>
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            </div>
            <h3>Solutions & Rationale</h3>
            <p>
              Every question comes with step-by-step solutions and an
              explanation of why JEFF predicted that topic would appear.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className={styles.footer}>
        <p>
          Built with Gemini 2.5 Pro •{" "}
          <a
            href="https://ai.google.dev"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google AI
          </a>
        </p>
      </footer>
    </main>
  );
}
