export interface MathTextSegment {
  text: string;
  isMath: boolean;
  isDisplay: boolean;
}

/** Standalone SVGs must carry their own MathJax glyph definitions. */
export const MATHJAX_SVG_FONT_CACHE = "local" as const;

/**
 * Escape dollar signs that introduce ordinary currency amounts so MathJax
 * does not pair two prices and treat the prose between them as an equation.
 *
 * Real math remains untouched, including `$50 + 60 = 110$`, because a math
 * operator or closing delimiter follows the leading number instead of prose.
 */
export function protectCurrencyDollars(text: string): string {
  return text.replace(
    /(^|[^\\$])\$(\d[\d,]*(?:\.\d{1,2})?)(?=(?:\s+[A-Za-z]|\s*$|[.,;:!?)](?:\s|$)))/g,
    (_match, prefix: string, amount: string) => `${prefix}\\$${amount}`,
  );
}

function restoreEscapedDollars(text: string): string {
  return text.replace(/\\\$/g, "$");
}

function findUnescapedDelimiter(text: string, delimiter: "$" | "$$", start: number): number {
  for (let index = start; index <= text.length - delimiter.length; index += 1) {
    if (text[index] === "\\") {
      index += 1;
      continue;
    }
    if (text.startsWith(delimiter, index)) return index;
  }
  return -1;
}

/**
 * Split prose and LaTeX for PDF export using the same currency rules as the
 * browser renderer. Unmatched delimiters stay visible as ordinary text.
 */
export function parseMathTextSegments(text: string): MathTextSegment[] {
  const protectedText = protectCurrencyDollars(text);
  const segments: MathTextSegment[] = [];
  let cursor = 0;

  while (cursor < protectedText.length) {
    const start = findUnescapedDelimiter(protectedText, "$", cursor);
    if (start === -1) {
      segments.push({
        text: restoreEscapedDollars(protectedText.slice(cursor)),
        isMath: false,
        isDisplay: false,
      });
      break;
    }

    const isDisplay = protectedText.startsWith("$$", start);
    const delimiter: "$" | "$$" = isDisplay ? "$$" : "$";
    const contentStart = start + delimiter.length;
    const end = findUnescapedDelimiter(protectedText, delimiter, contentStart);

    if (end === -1) {
      segments.push({
        text: restoreEscapedDollars(protectedText.slice(cursor)),
        isMath: false,
        isDisplay: false,
      });
      break;
    }

    if (start > cursor) {
      segments.push({
        text: restoreEscapedDollars(protectedText.slice(cursor, start)),
        isMath: false,
        isDisplay: false,
      });
    }

    segments.push({
      text: protectedText.slice(contentStart, end),
      isMath: true,
      isDisplay,
    });
    cursor = end + delimiter.length;
  }

  return segments.filter((segment) => segment.text.length > 0);
}
