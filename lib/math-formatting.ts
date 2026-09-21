export interface MathTextSegment {
  text: string;
  isMath: boolean;
  isDisplay: boolean;
}

/** Standalone SVGs must carry their own MathJax glyph definitions. */
export const MATHJAX_SVG_FONT_CACHE = "local" as const;

/**
 * Models occasionally put an English list connector inside inline math, e.g.
 * `$1, -9, and 7$`. TeX ignores prose spaces there and renders `and7` as
 * italic math letters. Move the connector back into prose while preserving
 * the math expressions on either side.
 */
export function normalizeMathProse(text: string): string {
  return text.replace(/(?<![\\$])\$([^$\n]+)\$(?!\$)/g, (match, content: string) => {
    const list = content.match(/^(.*?),\s*(and|or)(?:\s+|(?=\d))(.+)$/i);
    if (!list) return match;
    const left = list[1].trimEnd();
    const right = list[3].trimStart();
    if (!left || !right || /\\text\s*\{/.test(content)) return match;
    return `$${left}$, ${list[2]} $${right}$`;
  });
}

/**
 * Escape dollar signs that introduce ordinary currency amounts so MathJax
 * does not pair two prices and treat the prose between them as an equation.
 *
 * Real math remains untouched, including `$50 + 60 = 110$`, because a math
 * operator or closing delimiter follows the leading number instead of prose.
 */
export function protectCurrencyDollars(text: string): string {
  return text.replace(
    /(^|[^\\$])\$(\d[\d,]*(?:\.\d{1,2})?)(?=(?:\s+[A-Za-z]|\s*$|(?:,(?!\s*[-+\d\\])|[.;:!?)])(?:\s|$)))/g,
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
  const protectedText = protectCurrencyDollars(normalizeMathProse(text));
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
