/** Convert a font measurement in points to jsPDF page coordinates. */
export function pointsToPdfUnits(points: number, scaleFactor: number): number {
  return points / scaleFactor;
}

/** MathJax SVG width and height are measured in ex units. */
export function mathExToPdfUnits(ex: number, fontSizePt: number, scaleFactor: number): number {
  return pointsToPdfUnits(ex * fontSizePt * 0.45, scaleFactor);
}
