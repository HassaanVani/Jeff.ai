"use client";

import { useEffect, useRef, type RefObject } from "react";
import { MATHJAX_SVG_FONT_CACHE, normalizeMathProse, protectCurrencyDollars } from "@/lib/math-formatting";

interface MathRendererProps {
  text: string;
  className?: string;
  tagName?: "div" | "span" | "p" | "h2" | "h3";
}

interface MathJaxRuntime {
  tex?: unknown;
  options?: unknown;
  svg?: unknown;
  startup?: { promise?: Promise<void>; typeset?: boolean };
  typesetPromise?: (elements?: HTMLElement[]) => Promise<void>;
  tex2svg?: (latex: string, options?: { display?: boolean }) => HTMLElement;
}

declare global {
  interface Window {
    MathJax?: MathJaxRuntime;
  }
}

let mathJaxLoadingPromise: Promise<MathJaxRuntime | null> | null = null;

/**
 * Load MathJax from the local /tex-svg.js bundle.
 * Returns a Promise that resolves to the MathJax object once
 * the library is fully initialized (typesetPromise is available).
 */
export function loadMathJax(): Promise<MathJaxRuntime | null> {
  if (typeof window === "undefined") return Promise.resolve(null);

  // Already fully initialized — return immediately
  const existing = window.MathJax;
  if (existing && typeof existing.typesetPromise === "function") {
    return Promise.resolve(existing);
  }

  // Loading already in progress — return the same promise
  if (mathJaxLoadingPromise) {
    return mathJaxLoadingPromise;
  }

  mathJaxLoadingPromise = new Promise((resolve) => {
    // Double-check inside the promise constructor
    const current = window.MathJax;
    if (current && typeof current.typesetPromise === "function") {
      resolve(current);
      return;
    }

    // Set configuration before loading the script.
    // Only set if MathJax hasn't been configured yet.
    if (!current || !current.tex) {
      window.MathJax = {
        tex: {
          inlineMath: [
            ["$", "$"],
            ["\\(", "\\)"],
          ],
          displayMath: [
            ["$$", "$$"],
            ["\\[", "\\]"],
          ],
          processEscapes: true,
        },
        options: {
          skipHtmlTags: ["script", "noscript", "style", "textarea", "pre", "code"],
        },
        svg: {
          // PDF export serializes each expression as a standalone SVG before
          // rasterizing it. A global cache leaves glyph paths elsewhere in the
          // page, so the serialized image contains empty <use> references.
          fontCache: MATHJAX_SVG_FONT_CACHE,
        },
        startup: {
          typeset: false,
        },
      };
    }

    // Helper: poll until MathJax is fully ready
    const pollUntilReady = () => {
      const interval = setInterval(() => {
        const mj = window.MathJax;
        if (mj && typeof mj.typesetPromise === "function") {
          clearInterval(interval);
          resolve(mj);
        }
      }, 50);
    };

    // If the script tag already exists (e.g. from a previous render cycle),
    // just wait for MathJax to finish initializing.
    if (document.querySelector('script[src="/tex-svg.js"]')) {
      pollUntilReady();
      return;
    }

    const script = document.createElement("script");
    script.src = "/tex-svg.js";
    script.async = true;
    script.onload = () => {
      const mj = window.MathJax;
      if (mj?.startup?.promise) {
        mj.startup.promise.then(() => resolve(mj));
      } else {
        pollUntilReady();
      }
    };
    script.onerror = () => {
      console.error("Failed to load MathJax from /tex-svg.js");
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return mathJaxLoadingPromise;
}

/**
 * Inner component that owns a single DOM node and never lets React
 * touch its innerHTML. The parent uses `key={text}` to force a fresh
 * mount whenever the text prop changes, which avoids React reconciliation
 * conflicts with MathJax's DOM mutations.
 */
function MathRendererInner({
  text,
  className,
  tagName = "p",
}: MathRendererProps) {
  const containerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function typeset() {
      const mathJax = await loadMathJax();
      if (cancelled || !containerRef.current) return;
      if (!mathJax) {
        // MathJax failed to load — show raw text as fallback
        containerRef.current.textContent = text;
        return;
      }

      try {
        // Escape currency markers before MathJax sees them. Otherwise two
        // prices such as "$50 ... $60" become one accidental math block.
        containerRef.current.textContent = protectCurrencyDollars(normalizeMathProse(text));

        // Typeset the container
        await mathJax.typesetPromise?.([containerRef.current]);
      } catch (err) {
        // If typesetting fails, the raw text is already visible as a fallback
        console.warn("MathJax typesetting error:", err);
      }
    }

    typeset();

    return () => {
      cancelled = true;
    };
  }, [text]);

  // Render an empty element — all content is written via the ref in useEffect.
  // This prevents React from ever managing or reconciling the inner DOM,
  // which is critical because MathJax replaces text nodes with SVG elements.
  const commonProps = { className, style: { whiteSpace: "pre-wrap" as const } };
  if (tagName === "div") return <div ref={containerRef as RefObject<HTMLDivElement>} {...commonProps} />;
  if (tagName === "span") return <span ref={containerRef as RefObject<HTMLSpanElement>} {...commonProps} />;
  if (tagName === "h2") return <h2 ref={containerRef as RefObject<HTMLHeadingElement>} {...commonProps} />;
  if (tagName === "h3") return <h3 ref={containerRef as RefObject<HTMLHeadingElement>} {...commonProps} />;
  return <p ref={containerRef as RefObject<HTMLParagraphElement>} {...commonProps} />;
}

/**
 * Public MathRenderer component.
 * Uses `key={text}` to force React to unmount and remount the inner
 * component whenever the text changes. This guarantees a fresh DOM node
 * for each unique text value, eliminating reconciliation conflicts.
 */
export default function MathRenderer(props: MathRendererProps) {
  return <MathRendererInner key={props.text} {...props} />;
}
