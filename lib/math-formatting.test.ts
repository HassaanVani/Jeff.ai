import { describe, expect, it } from "vitest";
import {
  MATHJAX_SVG_FONT_CACHE,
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
  });

  it("does not change genuine inline or display equations", () => {
    expect(protectCurrencyDollars("Use $x = 50$ and $$y = 60$$.")).toBe(
      "Use $x = 50$ and $$y = 60$$.",
    );
    expect(protectCurrencyDollars("Compute $50 + 60 = 110$.")).toBe(
      "Compute $50 + 60 = 110$.",
    );
  });

  it("does not double-escape explicit currency", () => {
    expect(protectCurrencyDollars("Price: \\$50 each")).toBe("Price: \\$50 each");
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
});

