import { describe, expect, it } from "vitest";
import {
  MATHJAX_SVG_FONT_CACHE,
  normalizeBareLatex,
  normalizeMathProse,
  normalizeMathText,
  parseMathTextSegments,
  protectCurrencyDollars,
} from "./math-formatting";

describe("MathJax SVG configuration", () => {
  it("keeps exported equations self-contained", () => {
    expect(MATHJAX_SVG_FONT_CACHE).toBe("local");
  });
});

describe("protectCurrencyDollars", () => {
  it("keeps multiple accounting prices out of MathJax", () => {
    const text = "Beginning inventory was $50 each. The next purchase was $60 each.";
    expect(protectCurrencyDollars(text)).toBe(
      "Beginning inventory was \\$50 each. The next purchase was \\$60 each.",
    );
  });

  it("handles commas, decimals, punctuation, and end-of-line prices", () => {
    expect(protectCurrencyDollars("Pay $1,250.50 per month, then $900.")).toBe(
      "Pay \\$1,250.50 per month, then \\$900.",
    );
    expect(protectCurrencyDollars("Total: $42")).toBe("Total: \\$42");
    expect(protectCurrencyDollars("It costs $50, then $60.")).toBe(
      "It costs \\$50, then \\$60.",
    );
  });

  it("does not change genuine inline or display equations", () => {
    expect(protectCurrencyDollars("Use $x = 50$ and $$y = 60$$.")).toBe(
      "Use $x = 50$ and $$y = 60$$.",
    );
    expect(protectCurrencyDollars("Compute $50 + 60 = 110$.")).toBe(
      "Compute $50 + 60 = 110$.",
    );
    expect(protectCurrencyDollars("Eigenvalues: $1, -9$, and $7$.")).toBe(
      "Eigenvalues: $1, -9$, and $7$.",
    );
  });

  it("does not double-escape explicit currency", () => {
    expect(protectCurrencyDollars("Price: \\$50 each")).toBe("Price: \\$50 each");
  });
});

describe("normalizeMathProse", () => {
  it("moves an English list connector out of inline math", () => {
    expect(normalizeMathProse("The eigenvalues are $1, -9, and 7$."))
      .toBe("The eigenvalues are $1, -9$, and $7$.");
    expect(normalizeMathProse("Choose $\\lambda_1, \\lambda_2, or \\lambda_3$."))
      .toBe("Choose $\\lambda_1, \\lambda_2$, or $\\lambda_3$.");
    expect(normalizeMathProse("The eigenvalues are $1, -9, and7$."))
      .toBe("The eigenvalues are $1, -9$, and $7$.");
  });

  it("leaves equations, display math, explicit TeX prose, and currency alone", () => {
    const text = "Use $x + y = 7$, $$1, -9, and 7$$, $x, \\text{and} y$, and \\$50.";
    expect(normalizeMathProse(text)).toBe(text);
  });
});

describe("normalizeBareLatex", () => {
  it("wraps bare vector notation from generated questions", () => {
    const text = "Let \\mathbf{a} = \\langle 1, -2, 3 \\rangle and find \\mathbf{c} = 2\\mathbf{a} - 3\\mathbf{b}.";
    expect(normalizeBareLatex(text)).toBe(
      "Let $\\mathbf{a}$ = $\\langle$ 1, -2, 3 $\\rangle$ and find $\\mathbf{c}$ = 2$\\mathbf{a}$ - 3$\\mathbf{b}$.",
    );
  });

  it("handles standalone symbols, nested arguments, and scripts", () => {
    expect(normalizeBareLatex("Find \\theta_1 and \\frac{\\sqrt{x + 1}}{2}."))
      .toBe("Find $\\theta_1$ and $\\frac{\\sqrt{x + 1}}{2}$.");
  });

  it("does not alter already delimited math", () => {
    const text = "Use $\\mathbf{u} \\cdot \\mathbf{v}$, \\(\\theta\\), and $$\\frac{1}{2}$$.";
    expect(normalizeBareLatex(text)).toBe(text);
  });

  it("keeps a complete bare matrix environment together", () => {
    expect(normalizeBareLatex("A = \\begin{bmatrix}1 & 2 \\\\ 3 & 4\\end{bmatrix}."))
      .toBe("A = $\\begin{bmatrix}1 & 2 \\\\ 3 & 4\\end{bmatrix}$.");
  });

  it("combines delimiter and bare-command repairs", () => {
    expect(normalizeMathText("Values are $1, -9, and 7$ for \\mathbf{a}."))
      .toBe("Values are $1, -9$, and $7$ for $\\mathbf{a}$.");
  });
});

describe("parseMathTextSegments", () => {
  it("returns accounting currency as plain text", () => {
    expect(parseMathTextSegments("Inventory was $50 each and later $60 each.")).toEqual([
      {
        text: "Inventory was $50 each and later $60 each.",
        isMath: false,
        isDisplay: false,
      },
    ]);
  });

  it("separates real inline math from prose", () => {
    expect(parseMathTextSegments("Solve $x^2 = 16$ now.")).toEqual([
      { text: "Solve ", isMath: false, isDisplay: false },
      { text: "x^2 = 16", isMath: true, isDisplay: false },
      { text: " now.", isMath: false, isDisplay: false },
    ]);
  });

  it("leaves an unmatched delimiter visible", () => {
    expect(parseMathTextSegments("A stray $ should remain.")).toEqual([
      { text: "A stray $ should remain.", isMath: false, isDisplay: false },
    ]);
  });

  it("exports list prose separately from its math values", () => {
    expect(parseMathTextSegments("Eigenvalues: $1, -9, and 7$.")).toEqual([
      { text: "Eigenvalues: ", isMath: false, isDisplay: false },
      { text: "1, -9", isMath: true, isDisplay: false },
      { text: ", and ", isMath: false, isDisplay: false },
      { text: "7", isMath: true, isDisplay: false },
      { text: ".", isMath: false, isDisplay: false },
    ]);
  });
});

