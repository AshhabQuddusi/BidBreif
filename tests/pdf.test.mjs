import assert from "node:assert/strict";
import test from "node:test";
import { readPdf } from "../lib/pdf.mjs";

function onePagePdf(stream) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "\nendstream",
  ];
  let content = "%PDF-1.4\n";
  const offsets = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(content));
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const start = Buffer.byteLength(content);
  content += "xref\n0 6\n0000000000 65535 f \n";
  content += offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  content += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(content);
}

test("extracts selectable text as ordered source lines", async () => {
  const stream = "BT /F1 12 Tf 12 272 Td (Closing date: 12 December 2026) Tj 0 -18 Td (EMD: Upload proof of deposit.) Tj ET";
  assert.deepEqual(await readPdf(onePagePdf(stream)), ["Closing date: 12 December 2026\nEMD: Upload proof of deposit."]);
});

test("asks for OCR text when the PDF page has no text layer", async () => {
  await assert.rejects(readPdf(onePagePdf("0 0 300 300 re f")), /no readable text/);
});

test("rejects bytes that are not a PDF", async () => {
  await assert.rejects(readPdf(Buffer.from("Not a PDF")), /selectable text/);
});
