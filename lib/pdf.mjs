import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const packagePath = fileURLToPath(import.meta.resolve("pdfjs-dist/package.json"));
const fonts = dirname(packagePath).replaceAll("\\", "/") + "/standard_fonts/";

export async function readPdf(bytes, maxCharacters = Infinity) {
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
    let remaining = maxCharacters;
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const { items } = await page.getTextContent();
      let line = [];
      let lastY;
      let lastEnd;
      const lines = [];
      const flush = () => {
        if (line.length) lines.push(line.join(" "));
        line = [];
        lastEnd = undefined;
      };
      for (const item of items) {
        if (!("str" in item)) continue;
        const y = item.transform[5];
        if (lastY !== undefined && Math.abs(y - lastY) > 2) flush();
        const text = item.str.trim();
        if (text) {
          // PDF.js can split a printed amount into adjacent fragments when its font changes.
          const previous = line.at(-1);
          const touches = Math.abs(item.transform[4] - lastEnd) < 0.5 && !/^\s/.test(item.str);
          const amount = /\b\d[\d,]*(?:\.\d+)?(?:\/-?)?$/.test(previous);
          if (touches && amount && /^(?:[,.]\d+\/?|\/-?|-)$/.test(text)) line[line.length - 1] += text;
          else line.push(text);
        }
        lastEnd = text && !/\s$/.test(item.str) ? item.transform[4] + item.width : undefined;
        if (item.hasEOL) flush();
        lastY = y;
      }
      flush();
      const text = lines.join("\n");
      if (text.length > remaining) {
        const error = new Error("This document exceeds the text limit.");
        error.code = "textLimit";
        throw error;
      }
      remaining -= text.length;
      pages.push(text);
      page.cleanup();
    }
    if (!pages.some(text => text.trim())) throw new Error("This PDF contains no readable text. Paste OCR text or use a selectable PDF.");
    return pages;
  } finally {
    await task.destroy();
  }
}
