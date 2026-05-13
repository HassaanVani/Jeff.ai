import fs from "fs";
import path from "path";

async function main() {
    const { PDFParse } = await import("pdf-parse");

    const file = path.join(process.cwd(), "Cluster-Info", "2025-physics-cluster-with-answers-from NYS.pdf");
    const buffer = fs.readFileSync(file);
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    const text = result.text?.trim() || "";
    
    // Print remaining text
    console.log(text.substring(5500));
}

main();
