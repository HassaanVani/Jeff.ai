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

function isEscaped(text: string, index: number): boolean {
  let backslashes = 0;
  for (let cursor = index - 1; cursor >= 0 && text[cursor] === "\\"; cursor -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function findClosingMathDelimiter(text: string, delimiter: string, start: number): number {
  for (let index = start; index <= text.length - delimiter.length; index += 1) {
    if (!isEscaped(text, index) && text.startsWith(delimiter, index)) return index;
  }
  return -1;
}

function consumeBalancedGroup(text: string, start: number): number {
  if (text[start] !== "{") return start;
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === "{" && !isEscaped(text, index)) depth += 1;
    if (text[index] === "}" && !isEscaped(text, index)) {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return start;
}

function consumeBareLatexCommand(text: string, start: number): number {
  const command = text.slice(start).match(/^\\[A-Za-z]+/);
  if (!command) return start;

  let cursor = start + command[0].length;
  while (cursor < text.length) {
    let tokenStart = cursor;
    while (tokenStart < text.length && /\s/.test(text[tokenStart])) tokenStart += 1;

    if (text[tokenStart] === "{") {
      const groupEnd = consumeBalancedGroup(text, tokenStart);
      if (groupEnd === tokenStart) break;
      cursor = groupEnd;
      continue;
    }

    if (text[tokenStart] !== "_" && text[tokenStart] !== "^") break;
    tokenStart += 1;
    while (tokenStart < text.length && /\s/.test(text[tokenStart])) tokenStart += 1;
    if (text[tokenStart] === "{") {
      const groupEnd = consumeBalancedGroup(text, tokenStart);
      if (groupEnd === tokenStart) break;
      cursor = groupEnd;
    } else if (text[tokenStart] === "\\") {
      const commandEnd = consumeBareLatexCommand(text, tokenStart);
      cursor = commandEnd === tokenStart ? tokenStart + 1 : commandEnd;
    } else if (tokenStart < text.length) {
      cursor = tokenStart + 1;
    } else {
      break;
    }
  }

  return cursor;
}

/**
 * Gemini occasionally returns valid TeX commands without math delimiters.
 * MathJax deliberately ignores those commands, leaving strings such as
 * `\\mathbf{a}` visible to the student. Wrap each bare command as inline math
 * while preserving expressions that already use $, $$, \\(...\\), or \\[...\\].
 */
export function normalizeBareLatex(text: string): string {
  let output = "";
  let cursor = 0;

  while (cursor < text.length) {
    const delimiter = text.startsWith("$$", cursor)
      ? "$$"
      : text[cursor] === "$" && !isEscaped(text, cursor)
        ? "$"
        : text.startsWith("\\(", cursor)
          ? "\\)"
          : text.startsWith("\\[", cursor)
            ? "\\]"
            : null;

    if (delimiter) {
      const openerLength = delimiter === "\\)" || delimiter === "\\]" ? 2 : delimiter.length;
      const end = findClosingMathDelimiter(text, delimiter, cursor + openerLength);
      if (end !== -1) {
        output += text.slice(cursor, end + delimiter.length);
        cursor = end + delimiter.length;
        continue;
      }
    }

    if (text[cursor] === "\\" && /[A-Za-z]/.test(text[cursor + 1] ?? "")) {
      const commandEnd = consumeBareLatexCommand(text, cursor);
      const command = text.slice(cursor, commandEnd).trimEnd();

      if (command.startsWith("\\begin{")) {
        const environment = command.match(/^\\begin\{([^{}]+)\}/)?.[1];
        const closing = environment ? `\\end{${environment}}` : "";
        const environmentEnd = closing ? text.indexOf(closing, commandEnd) : -1;
        if (environmentEnd !== -1) {
          const end = environmentEnd + closing.length;
          output += `$${text.slice(cursor, end)}$`;
          cursor = end;
          continue;
        }
      }

      output += `$${command}$`;
      cursor = commandEnd;
      continue;
    }

    output += text[cursor];
    cursor += 1;
  }

  return output;
}

export function normalizeMathText(text: string): string {
  return normalizeBareLatex(normalizeMathProse(text));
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
  const protectedText = protectCurrencyDollars(normalizeMathText(text));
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
