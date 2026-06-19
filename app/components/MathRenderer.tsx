"use client";

import { useEffect, useRef } from "react";

interface MathRendererProps {
  text: string;
  className?: string;
  tagName?: "div" | "span" | "p" | "h2" | "h3";
}

let mathJaxLoadingPromise: Promise<any> | null = null;

/**
 * Load MathJax from the local /tex-svg.js bundle.
 * Returns a Promise that resolves to the MathJax object once
 * the library is fully initialized (typesetPromise is available).
 */
export function loadMathJax(): Promise<any> {
  if (typeof window === "undefined") return Promise.resolve(null);

  // Already fully initialized — return immediately
  const existing = (window as any).MathJax;
  if (existing && typeof existing.typesetPromise === "function") {
    return Promise.resolve(existing);
  }

  // Loading already in progress — return the same promise
  if (mathJaxLoadingPromise) {
    return mathJaxLoadingPromise;
  }

  mathJaxLoadingPromise = new Promise((resolve) => {
    // Double-check inside the promise constructor
    const current = (window as any).MathJax;
    if (current && typeof current.typesetPromise === "function") {
      resolve(current);
      return;
    }

    // Set configuration before loading the script.
    // Only set if MathJax hasn't been configured yet.
    if (!current || !current.tex) {
      (window as any).MathJax = {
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
          fontCache: "global",
        },
        startup: {
          typeset: false,
        },
      };
    }

    // Helper: poll until MathJax is fully ready
    const pollUntilReady = () => {
      const interval = setInterval(() => {
        const mj = (window as any).MathJax;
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
      const mj = (window as any).MathJax;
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
  const Tag = tagName as any;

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
        // Write raw text into the DOM node (React is not managing this content)
        containerRef.current.textContent = text;

        // Typeset the container
        await mathJax.typesetPromise([containerRef.current]);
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
  return <Tag ref={containerRef} className={className} style={{ whiteSpace: "pre-wrap" }} />;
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
