"use client";

import React, { useEffect, useRef } from "react";

interface MathRendererProps {
  text: string;
  className?: string;
  tagName?: "div" | "span" | "p" | "h2" | "h3";
}

let mathJaxLoadingPromise: Promise<any> | null = null;

export function loadMathJax(): Promise<any> {
  if (typeof window === "undefined") return Promise.resolve(null);

  const existingMathJax = (window as any).MathJax;
  if (existingMathJax && existingMathJax.typesetPromise) {
    return Promise.resolve(existingMathJax);
  }

  if (mathJaxLoadingPromise) {
    return mathJaxLoadingPromise;
  }

  mathJaxLoadingPromise = new Promise((resolve) => {
    // Check again inside in case it got populated synchronously
    const currentMathJax = (window as any).MathJax;
    if (currentMathJax && currentMathJax.typesetPromise) {
      resolve(currentMathJax);
      return;
    }

    // Set configuration if not already present
    if (!currentMathJax || !currentMathJax.tex) {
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
          typeset: false, // Prevents automatic typesetting of the whole page on script load
        },
      };
    }

    // Check if the script tag is already in head
    const existingScript = document.querySelector('script[src="/tex-svg.js"]');
    if (existingScript) {
      // If script exists but MathJax is not initialized yet, poll/wait for it
      const interval = setInterval(() => {
        const mJax = (window as any).MathJax;
        if (mJax && mJax.typesetPromise) {
          clearInterval(interval);
          resolve(mJax);
        }
      }, 50);
      return;
    }

    const script = document.createElement("script");
    script.src = "/tex-svg.js";
    script.async = true;
    script.onload = () => {
      const mathJax = (window as any).MathJax;
      if (mathJax && mathJax.startup && mathJax.startup.promise) {
        mathJax.startup.promise.then(() => {
          resolve(mathJax);
        });
      } else {
        // Fallback polling if startup promise is missing or already resolved
        const interval = setInterval(() => {
          const mJax = (window as any).MathJax;
          if (mJax && mJax.typesetPromise) {
            clearInterval(interval);
            resolve(mJax);
          }
        }, 50);
      }
    };
    script.onerror = () => {
      console.error("Failed to load MathJax locally");
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return mathJaxLoadingPromise;
}

export default function MathRenderer({
  text,
  className,
  tagName = "p",
}: MathRendererProps) {
  const containerRef = useRef<HTMLElement>(null);
  const Tag = tagName as any;

  // Escape HTML characters to avoid browser layout interpretation issues,
  // but keep LaTeX equations intact.
  const escapedHtml = React.useMemo(() => {
    if (!text) return "";
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }, [text]);

  useEffect(() => {
    let active = true;

    async function typeset() {
      const mathJax = await loadMathJax();
      if (!mathJax || !active || !containerRef.current) return;

      try {
        if (mathJax.typesetClear) {
          try {
            mathJax.typesetClear([containerRef.current]);
          } catch (e) {
            // Ignore if typesetting clearing fails for un-rendered elements
          }
        }
        
        // Re-set raw text before typesetting to start from the raw LaTeX
        containerRef.current.innerText = text;
        
        if (mathJax.typesetPromise) {
          await mathJax.typesetPromise([containerRef.current]);
        }
      } catch (err) {
        console.error("MathJax typesetting error:", err);
      }
    }

    typeset();

    return () => {
      active = false;
    };
  }, [text]);

  return (
    <Tag
      ref={containerRef}
      className={className}
      style={{ whiteSpace: "pre-wrap" }}
      dangerouslySetInnerHTML={{ __html: escapedHtml }}
    />
  );
}
