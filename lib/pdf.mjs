import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const packagePath = fileURLToPath(import.meta.resolve("pdfjs-dist/package.json"));
const fonts = dirname(packagePath).replaceAll("\\", "/") + "/standard_fonts/";

export async function readPdf(bytes) {
  if (!bytes.subarray(0, 1024).toString().includes("%PDF-")) throw new Error("Choose a PDF with selectable text.");
  const task = getDocument({ data: Uint8Array.from(bytes), standardFontDataUrl: fonts, useSystemFonts: false, isEvalSupported: false });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 12) {
      const error = new Error("Choose up to 12 pages. Export the eligibility, submission and corrigendum pages from longer tenders.");
      error.code = "pageLimit";
      throw error;
    }
    const pages = [];
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const { items } = await page.getTextContent();
      let line = [];
      let lastY;
      const lines = [];
      const flush = () => {
        if (line.length) lines.push(line.join(" "));
        line = [];
      };
      for (const item of items) {
        if (!("str" in item)) continue;
        const y = item.transform[5];
        if (lastY !== undefined && Math.abs(y - lastY) > 2) flush();
        if (item.str.trim()) line.push(item.str.trim());
        if (item.hasEOL) flush();
        lastY = y;
      }
      flush();
      pages.push(lines.join("\n"));
      page.cleanup();
    }
    if (!pages.some(text => text.trim())) throw new Error("This PDF contains no readable text. Paste OCR text or use a selectable PDF.");
    return pages;
  } finally {
    await task.destroy();
  }
}
