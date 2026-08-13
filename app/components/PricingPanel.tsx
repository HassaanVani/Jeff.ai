"use client";

import { CREDIT_PACKS, FREE_GENERATION_LIMIT, type CreditPackId } from "@/lib/billing";
import styles from "../page.module.css";

interface PricingPanelProps {
  remainingGenerations: number | null;
  purchasing: CreditPackId | null;
  onPurchase: (packId: CreditPackId) => void;
  onClose?: () => void;
  compact?: boolean;
}

export default function PricingPanel({
  remainingGenerations,
  purchasing,
  onPurchase,
  onClose,
  compact = false,
}: PricingPanelProps) {
  return (
    <section className={`${styles.pricingPanel} ${compact ? styles.pricingPanelCompact : ""}`} aria-labelledby="pricing-title">
      <header className={styles.pricingHeader}>
        <div>
          <p className={styles.pricingEyebrow}>Pay once. Keep every exam.</p>
          <h2 id="pricing-title">Choose how much practice you need.</h2>
          <p>Credits never expire. Printing, sharing, saving, answers, and exam mode are always included.</p>
        </div>
        {onClose ? <button type="button" className={styles.pricingClose} onClick={onClose} aria-label="Close pricing">×</button> : null}
      </header>

      {remainingGenerations !== null ? (
        <p className={styles.creditBalance}>
          <strong>{remainingGenerations}</strong> {remainingGenerations === 1 ? "generation" : "generations"} available
        </p>
      ) : (
        <p className={styles.creditBalance}><strong>Legacy Pro</strong> remains active</p>
      )}

      <div className={styles.pricingGrid}>
        <article className={styles.priceCard}>
          <div>
            <p className={styles.priceName}>Free</p>
            <p className={styles.priceValue}>$0</p>
            <p className={styles.priceDescription}>Try the complete JEFF workflow.</p>
          </div>
          <ul>
            <li>{FREE_GENERATION_LIMIT} complete exam generations</li>
            <li>All study and sharing features</li>
            <li>No credit card</li>
          </ul>
          <span className={styles.currentPlan}>Included automatically</span>
        </article>

        {Object.values(CREDIT_PACKS).map((pack) => (
          <article className={`${styles.priceCard} ${pack.id === "semester" ? styles.priceCardFeatured : ""}`} key={pack.id}>
            <div>
              <p className={styles.priceName}>{pack.name}</p>
              <p className={styles.priceValue}>{pack.priceLabel}<small> once</small></p>
              <p className={styles.priceDescription}>{pack.description}</p>
            </div>
            <ul>
              <li>{pack.credits} successful generations</li>
              <li>Credits never expire</li>
              <li>Failed generations are refunded</li>
            </ul>
            <button
              type="button"
              className={styles.priceButton}
              disabled={purchasing !== null}
              onClick={() => onPurchase(pack.id)}
            >
              {purchasing === pack.id ? "Opening checkout..." : `Buy ${pack.name}`}
            </button>
          </article>
        ))}
      </div>

      <p className={styles.pricingFinePrint}>A generation is charged only after JEFF successfully creates an exam.</p>
    </section>
  );
}
