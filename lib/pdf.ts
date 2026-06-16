import jsPDF from "jspdf";
import { GeneratedExam } from "./gemini/client";
import { loadMathJax } from "../app/components/MathRenderer";

/**
 * Extract raw text from a base64-encoded PDF.
 * Returns the extracted text, or an empty string if extraction fails
 * (e.g. scanned image PDFs with no text layer).
 */
export async function extractTextFromPDF(base64Data: string): Promise<string> {
  try {
    const buffer = Buffer.from(base64Data, "base64");
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    return result.text?.trim() || "";
  } catch (err) {
    console.warn("PDF text extraction failed, falling back to multimodal:", err);
    return "";
  }
}
// Convert LaTeX and Unicode to ASCII — jsPDF's default Helvetica doesn't support Unicode
function cleanText(text: string): string {
  return text
    // LaTeX delimiters
    .replace(/\$\$(.*?)\$\$/g, "$1")
    .replace(/\$(.*?)\$/g, "$1")
    // LaTeX fractions and roots
    .replace(/\\frac\{(.*?)\}\{(.*?)\}/g, "($1)/($2)")
    .replace(/\\sqrt\[(.*?)\]\{(.*?)\}/g, "$1-root($2)")
    .replace(/\\sqrt\{(.*?)\}/g, "sqrt($1)")
    // LaTeX operators
    .replace(/\\times/g, "x")
    .replace(/\\cdot/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pm/g, "+/-")
    .replace(/\\mp/g, "-/+")
    .replace(/\\leq/g, "<=")
    .replace(/\\geq/g, ">=")
    .replace(/\\neq/g, "!=")
    .replace(/\\approx/g, "~=")
    .replace(/\\equiv/g, "===")
    .replace(/\\propto/g, " proportional to ")
    .replace(/\\infty/g, "infinity")
    .replace(/\\partial/g, "d")
    .replace(/\\nabla/g, "nabla")
    // LaTeX trig / math functions
    .replace(/\\(sin|cos|tan|sec|csc|cot|log|ln|exp|lim|max|min|sup|inf|det|deg|arg)/g, "$1")
    // LaTeX Greek letters
    .replace(/\\alpha/g, "alpha")
    .replace(/\\beta/g, "beta")
    .replace(/\\gamma/g, "gamma")
    .replace(/\\Gamma/g, "Gamma")
    .replace(/\\delta/g, "delta")
    .replace(/\\Delta/g, "Delta")
    .replace(/\\epsilon/g, "epsilon")
    .replace(/\\varepsilon/g, "epsilon")
    .replace(/\\zeta/g, "zeta")
    .replace(/\\eta/g, "eta")
    .replace(/\\theta/g, "theta")
    .replace(/\\Theta/g, "Theta")
    .replace(/\\iota/g, "iota")
    .replace(/\\kappa/g, "kappa")
    .replace(/\\lambda/g, "lambda")
    .replace(/\\Lambda/g, "Lambda")
    .replace(/\\mu/g, "mu")
    .replace(/\\nu/g, "nu")
    .replace(/\\xi/g, "xi")
    .replace(/\\Xi/g, "Xi")
    .replace(/\\pi/g, "pi")
    .replace(/\\Pi/g, "Pi")
    .replace(/\\rho/g, "rho")
    .replace(/\\sigma/g, "sigma")
    .replace(/\\Sigma/g, "Sigma")
    .replace(/\\tau/g, "tau")
    .replace(/\\upsilon/g, "upsilon")
    .replace(/\\phi/g, "phi")
    .replace(/\\Phi/g, "Phi")
    .replace(/\\varphi/g, "phi")
    .replace(/\\chi/g, "chi")
    .replace(/\\psi/g, "psi")
    .replace(/\\Psi/g, "Psi")
    .replace(/\\omega/g, "omega")
    .replace(/\\Omega/g, "Omega")
    // LaTeX calculus/set notation
    .replace(/\\sum/g, "sum")
    .replace(/\\prod/g, "prod")
    .replace(/\\int/g, "integral")
    .replace(/\\iint/g, "double-integral")
    .replace(/\\oint/g, "contour-integral")
    .replace(/\\in /g, " in ")
    .replace(/\\notin/g, " not in ")
    .replace(/\\subset/g, " subset ")
    .replace(/\\cup/g, " union ")
    .replace(/\\cap/g, " intersect ")
    .replace(/\\forall/g, "for all ")
    .replace(/\\exists/g, "there exists ")
    // LaTeX arrows
    .replace(/\\rightarrow/g, "->")
    .replace(/\\leftarrow/g, "<-")
    .replace(/\\Rightarrow/g, "=>")
    .replace(/\\Leftarrow/g, "<=")
    .replace(/\\leftrightarrow/g, "<->")
    .replace(/\\to/g, "->")
    // Superscripts and subscripts
    .replace(/\^(\d)/g, "^$1")
    .replace(/\^\{(.*?)\}/g, "^($1)")
    .replace(/_(\d)/g, "_$1")
    .replace(/_\{(.*?)\}/g, "_($1)")
    // Clean remaining LaTeX commands and braces
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}]/g, "")
    // Unicode math operators
    .replace(/[×]/g, "x")
    .replace(/[÷]/g, "/")
    .replace(/[±]/g, "+/-")
    .replace(/[∓]/g, "-/+")
    .replace(/[≤]/g, "<=")
    .replace(/[≥]/g, ">=")
    .replace(/[≠]/g, "!=")
    .replace(/[≈]/g, "~=")
    .replace(/[≡]/g, "===")
    .replace(/[∝]/g, " proportional to ")
    .replace(/[·•]/g, "*")
    .replace(/[−–—]/g, "-")
    .replace(/[√]/g, "sqrt")
    // Unicode Greek letters
    .replace(/[μµ]/g, "mu")
    .replace(/[π]/g, "pi")
    .replace(/[θϑ]/g, "theta")
    .replace(/[α]/g, "alpha")
    .replace(/[β]/g, "beta")
    .replace(/[γ]/g, "gamma")
    .replace(/[Γ]/g, "Gamma")
    .replace(/[δ]/g, "delta")
    .replace(/[Δ]/g, "Delta")
    .replace(/[ε]/g, "epsilon")
    .replace(/[ζ]/g, "zeta")
    .replace(/[η]/g, "eta")
    .replace(/[ι]/g, "iota")
    .replace(/[κ]/g, "kappa")
    .replace(/[λ]/g, "lambda")
    .replace(/[Λ]/g, "Lambda")
    .replace(/[ν]/g, "nu")
    .replace(/[ξ]/g, "xi")
    .replace(/[Ξ]/g, "Xi")
    .replace(/[Π]/g, "Pi")
    .replace(/[ρ]/g, "rho")
    .replace(/[σς]/g, "sigma")
    .replace(/[Σ]/g, "Sigma")
    .replace(/[τ]/g, "tau")
    .replace(/[υ]/g, "upsilon")
    .replace(/[φϕ]/g, "phi")
    .replace(/[Φ]/g, "Phi")
    .replace(/[χ]/g, "chi")
    .replace(/[ψ]/g, "psi")
    .replace(/[Ψ]/g, "Psi")
    .replace(/[ω]/g, "omega")
    .replace(/[Ω]/g, "Omega")
    // Unicode calculus / set notation
    .replace(/[∫]/g, "integral")
    .replace(/[∬]/g, "double-integral")
    .replace(/[∮]/g, "contour-integral")
    .replace(/[∑]/g, "sum")
    .replace(/[∏]/g, "prod")
    .replace(/[∂]/g, "d")
    .replace(/[∇]/g, "nabla")
    .replace(/[∞]/g, "infinity")
    .replace(/[∈]/g, " in ")
    .replace(/[∉]/g, " not in ")
    .replace(/[⊂⊆]/g, " subset ")
    .replace(/[∪]/g, " union ")
    .replace(/[∩]/g, " intersect ")
    .replace(/[∀]/g, "for all ")
    .replace(/[∃]/g, "there exists ")
    .replace(/[∅]/g, "empty set")
    // Unicode arrows
    .replace(/[→]/g, "->")
    .replace(/[←]/g, "<-")
    .replace(/[⇒]/g, "=>")
    .replace(/[⇐]/g, "<=")
    .replace(/[↔⇔]/g, "<->")
    .replace(/[↑]/g, "^")
    .replace(/[↓]/g, "v")
    // Misc symbols
    .replace(/[°]/g, " deg")
    .replace(/[℃]/g, " C")
    .replace(/[℉]/g, " F")
    .replace(/[Å]/g, "A")
    .replace(/[ℏ]/g, "h-bar")
    .replace(/[ℓ]/g, "l")
    // Quotes and whitespace
    .replace(/['']/g, "'")
    .replace(/[""]/g, '"')
    .replace(/[…]/g, "...")
    // Remove any remaining non-ASCII
    .replace(/[^\x00-\x7F]/g, "")
    .trim();
}

interface TextSegment {
  text: string;
  isMath: boolean;
  isDisplay: boolean;
}

function parseTextSegments(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let currentIdx = 0;
  
  while (currentIdx < text.length) {
    const nextDisplay = text.indexOf("$$", currentIdx);
    const nextInline = text.indexOf("$", currentIdx);
    
    if (nextDisplay === -1 && nextInline === -1) {
      segments.push({ text: text.slice(currentIdx), isMath: false, isDisplay: false });
      break;
    }
    
    if (nextDisplay !== -1 && (nextInline === -1 || nextDisplay <= nextInline)) {
      if (nextDisplay > currentIdx) {
        segments.push({ text: text.slice(currentIdx, nextDisplay), isMath: false, isDisplay: false });
      }
      const endDisplay = text.indexOf("$$", nextDisplay + 2);
      if (endDisplay === -1) {
        segments.push({ text: text.slice(nextDisplay + 2), isMath: true, isDisplay: true });
        break;
      }
      segments.push({ text: text.slice(nextDisplay + 2, endDisplay), isMath: true, isDisplay: true });
      currentIdx = endDisplay + 2;
    } else {
      if (nextInline > currentIdx) {
        segments.push({ text: text.slice(currentIdx, nextInline), isMath: false, isDisplay: false });
      }
      const endInline = text.indexOf("$", nextInline + 1);
      if (endInline === -1) {
        segments.push({ text: text.slice(nextInline + 1), isMath: true, isDisplay: false });
        break;
      }
      segments.push({ text: text.slice(nextInline + 1, endInline), isMath: true, isDisplay: false });
      currentIdx = endInline + 1;
    }
  }
  
  return segments.filter(s => s.text.length > 0);
}

interface MathImage {
  dataUrl: string;
  widthPt: number;
  heightPt: number;
  verticalAlignPt: number;
}

async function convertMathToImage(
  latex: string, 
  isDisplay: boolean, 
  fontSize: number
): Promise<MathImage | null> {
  if (typeof window === "undefined") return null;
  const MathJax = await loadMathJax();
  if (!MathJax) return null;
  
  try {
    const container = MathJax.tex2svg(latex, { display: isDisplay });
    const svg = container.querySelector("svg");
    if (!svg) return null;
    
    const svgWidthEx = parseFloat(svg.getAttribute("width") || "0");
    const svgHeightEx = parseFloat(svg.getAttribute("height") || "0");
    
    let verticalAlignEx = 0;
    const style = svg.getAttribute("style");
    if (style) {
      const match = style.match(/vertical-align:\s*(-?[\d.]+)\s*ex/);
      if (match) {
        verticalAlignEx = parseFloat(match[1]);
      }
    }
    
    const exToPt = fontSize * 0.45;
    const widthPt = svgWidthEx * exToPt;
    const heightPt = svgHeightEx * exToPt;
    const verticalAlignPt = verticalAlignEx * exToPt;
    
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    
    return new Promise<MathImage | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = 3;
        const canvas = document.createElement("canvas");
        canvas.width = widthPt * scale;
        canvas.height = heightPt * scale;
        
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, widthPt, heightPt);
        }
        
        const dataUrl = canvas.toDataURL("image/png");
        URL.revokeObjectURL(url);
        
        resolve({
          dataUrl,
          widthPt,
          heightPt,
          verticalAlignPt
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  } catch (err) {
    console.error("Math conversion to image failed:", err);
    return null;
  }
}

export async function exportPDF(exam: GeneratedExam) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const checkPageBreak = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const renderParagraph = async (
    text: string, 
    fontSize: number, 
    isBold: boolean = false, 
    indent: number = 0,
    lineSpacing: number = fontSize * 1.2
  ) => {
    doc.setFontSize(fontSize);
    doc.setFont("helvetica", isBold ? "bold" : "normal");
    doc.setTextColor(0);

    const segments = parseTextSegments(text);
    
    const resolvedSegments: { text: string; isMath: boolean; isDisplay: boolean; math?: MathImage }[] = [];
    for (const seg of segments) {
      if (seg.isMath) {
        const mathImg = await convertMathToImage(seg.text, seg.isDisplay, fontSize);
        if (mathImg) {
          resolvedSegments.push({ ...seg, math: mathImg });
        } else {
          resolvedSegments.push({ text: cleanText(seg.text), isMath: false, isDisplay: false });
        }
      } else {
        resolvedSegments.push(seg);
      }
    }

    let cx = margin + indent;
    const rightMargin = pageWidth - margin;
    let cy = y;

    for (const seg of resolvedSegments) {
      if (seg.isMath && seg.math) {
        const math = seg.math;
        if (seg.isDisplay) {
          y = cy + lineSpacing;
          checkPageBreak(math.heightPt + 10);
          
          const displayX = margin + (maxWidth - math.widthPt) / 2;
          doc.addImage(math.dataUrl, "PNG", displayX, y, math.widthPt, math.heightPt);
          
          y += math.heightPt + 6;
          cy = y;
          cx = margin + indent;
        } else {
          if (cx + math.widthPt > rightMargin) {
            y = cy + lineSpacing;
            checkPageBreak(Math.max(fontSize, math.heightPt) + 4);
            cy = y;
            cx = margin + indent;
          }
          
          const imgY = cy - math.heightPt - math.verticalAlignPt;
          doc.addImage(math.dataUrl, "PNG", cx, imgY, math.widthPt, math.heightPt);
          cx += math.widthPt + 2;
        }
      } else {
        const words = seg.text.split(/(\s+)/);
        
        for (const token of words) {
          if (token === "") continue;
          
          const tokenWidth = doc.getTextWidth(token);
          
          if (cx + tokenWidth > rightMargin && !token.match(/^\s+$/)) {
            y = cy + lineSpacing;
            checkPageBreak(fontSize + 4);
            cy = y;
            cx = margin + indent;
          }
          
          if (cx > margin + indent || !token.match(/^\s+$/)) {
            doc.text(token, cx, cy);
            cx += tokenWidth;
          }
        }
      }
    }
    
    y = cy + lineSpacing + 2;
  };

  // Title
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text(exam.title, margin, y);
  y += 10;

  // Meta
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(100);
  doc.text(`Total Points: ${exam.totalPoints}  •  Time Limit: ${exam.timeLimit}`, margin, y);
  y += 8;

  // Instructions
  if (exam.instructions) {
    doc.setTextColor(60);
    await renderParagraph(exam.instructions, 10);
  }

  // Divider
  doc.setDrawColor(180);
  doc.line(margin, y, pageWidth - margin, y);
  y += 12;
  doc.setTextColor(0);

  // Questions
  for (const q of exam.questions) {
    checkPageBreak(40);

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(`${q.number}.`, margin, y);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(100);
    doc.text(`(${q.points} pts)`, margin + 12, y);
    doc.setTextColor(0);
    y += 6;

    await renderParagraph(q.question, 11, false, 0);

    if (q.options && q.options.length > 0) {
      y += 2;
      for (const opt of q.options) {
        checkPageBreak(8);
        await renderParagraph(opt, 10, false, 8);
      }
    }

    if (!q.options || q.options.length === 0) {
      y += 4;
      doc.setDrawColor(200);
      for (let i = 0; i < 4; i++) {
        checkPageBreak(10);
        doc.line(margin, y, pageWidth - margin, y);
        y += 10;
      }
    }

    y += 10;
  }

  // Answer Key
  doc.addPage();
  y = margin;

  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text("ANSWER KEY", margin, y);
  y += 12;

  doc.setDrawColor(180);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  for (const q of exam.questions) {
    checkPageBreak(25);

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(`${q.number}.`, margin, y);
    y += 5;

    await renderParagraph(q.solution, 10, false, 0);
    y += 5;
  }

  doc.save(`${exam.title.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`);
}
