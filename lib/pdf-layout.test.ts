import { describe, expect, it } from "vitest";
import jsPDF from "jspdf";
import { mathExToPdfUnits, pointsToPdfUnits } from "./pdf-layout";

describe("PDF math sizing", () => {
  it("keeps inline MathJax expressions near the surrounding font size", () => {
    const pdf = new jsPDF();
    const scaleFactor = pdf.internal.scaleFactor;
    const fontSizePt = 11;

    expect(pointsToPdfUnits(fontSizePt, scaleFactor)).toBeCloseTo(3.88, 1);
    expect(mathExToPdfUnits(1, fontSizePt, scaleFactor)).toBeCloseTo(1.75, 1);
    expect(mathExToPdfUnits(10, fontSizePt, scaleFactor)).toBeLessThan(20);
  });
});
