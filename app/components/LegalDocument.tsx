import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { LEGAL_EFFECTIVE_DATE } from "@/lib/legal";
import styles from "../legal.module.css";

interface LegalDocumentProps {
  title: string;
  summary: string;
  children: ReactNode;
}

export default function LegalDocument({ title, summary, children }: LegalDocumentProps) {
  return (
    <main className={styles.page}>
      <header className={styles.siteHeader}>
        <Link href="/" className={styles.brand} aria-label="JEFF home">
          <Image src="/logo_indigo_sq.png" alt="" width={28} height={28} />
          <span>JEFF</span>
        </Link>
        <Link href="/" className={styles.returnLink}>Return to JEFF</Link>
      </header>

      <article className={styles.document}>
        <div className={styles.documentHeader}>
          <p className={styles.eyebrow}>Legal</p>
          <h1>{title}</h1>
          <p className={styles.summary}>{summary}</p>
          <p className={styles.effective}>Effective and last updated {LEGAL_EFFECTIVE_DATE}</p>
        </div>
        <div className={styles.content}>{children}</div>
      </article>
    </main>
  );
}
