import assert from "node:assert/strict";
import test from "node:test";
import { clauseSpan, documentCoverage } from "../lib/coverage.mjs";
import { readPdf } from "../lib/pdf.mjs";

function makePdf(...streams) {
  const pageIds = streams.map((_, index) => 4 + index * 2);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${streams.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (const [i, stream] of streams.entries()) {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageIds[i] + 1} 0 R >>`,
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    );
  }
  let content = "%PDF-1.4\n";
  const offsets = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(content));
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const start = Buffer.byteLength(content);
  const size = objects.length + 1;
  content += `xref\n0 ${size}\n0000000000 65535 f \n`;
  content += offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  content += `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(content);
}

test("extracts selectable text as ordered source lines", async () => {
  const stream = "BT /F1 12 Tf 12 272 Td (Closing date: 12 December 2026) Tj 0 -18 Td (EMD: Upload proof of deposit.) Tj ET";
  assert.deepEqual(await readPdf(makePdf(stream)), ["Closing date: 12 December 2026\nEMD: Upload proof of deposit."]);
});

test("preserves a deposit amount split by PDF font changes", async () => {
  const stream = "BT /F1 12 Tf 12 272 Td (EMD: Rs 12) Tj /F1 13 Tf (,000) Tj /F1 12 Tf (.00) Tj ET";
  assert.deepEqual(await readPdf(makePdf(stream)), ["EMD: Rs 12,000.00"]);
  const spaced = "BT /F1 12 Tf 12 272 Td (EMD: Rs 12 ) Tj /F1 13 Tf (,000) Tj ET";
  assert.deepEqual(await readPdf(makePdf(spaced)), ["EMD: Rs 12 ,000"]);
});

test("asks for OCR text when the PDF page has no text layer", async () => {
  await assert.rejects(readPdf(makePdf("0 0 300 300 re f")), /no readable text/);
});

test("keeps page numbers and reports pages without a text layer in a mixed PDF", async () => {
  const pages = await readPdf(makePdf(
    "BT /F1 12 Tf 12 272 Td (Tender title) Tj ET",
    "0 0 300 300 re f",
    "BT /F1 12 Tf 12 272 Td (EMD: Submit proof of deposit.) Tj ET",
  ));
  assert.deepEqual(pages, ["Tender title", "", "EMD: Submit proof of deposit."]);
  assert.deepEqual(documentCoverage([
    { name: "Tender.pdf", pages },
    { name: "Corrigendum", pages: ["Revised terms", " \n "] },
  ]), [
    { file: 0, name: "Tender.pdf", pages: 3, readable: 2, unreadable: [2] },
    { file: 1, name: "Corrigendum", pages: 2, readable: 1, unreadable: [2] },
  ]);
});

test("returns a distinct page-limit error for long PDFs", async () => {
  const stream = "BT /F1 12 Tf (Tender) Tj ET";
  await assert.rejects(readPdf(makePdf(...Array(13).fill(stream))), { code: "pageLimit" });
});

test("rejects a PDF that exceeds the combined extraction limit", async () => {
  const stream = "BT /F1 12 Tf 12 272 Td (Tender notice) Tj ET";
  await assert.rejects(readPdf(makePdf(stream, stream), 14), { code: "textLimit" });
});

test("rejects bytes that are not a PDF", async () => {
  await assert.rejects(readPdf(Buffer.from("Not a PDF")), /selectable text/);
});

test("cites the content of a wrapped requirement without renumbering extracted lines", () => {
  assert.deepEqual(clauseSpan([
    "Financial eligibility",
    "Turnover:",
    "The bidder must have turnover of INR 25 lakh.",
    "EMD: Upload the deposit receipt.",
  ], 1), {
    excerpt: "Turnover:\nThe bidder must have turnover of INR 25 lakh.",
    lineEnd: 3,
  });
  assert.deepEqual(clauseSpan([
    "Attach a work completion certificate",
    "for each of the two qualifying projects.",
  ], 0), {
    excerpt: "Attach a work completion certificate\nfor each of the two qualifying projects.",
    lineEnd: 2,
  });
  assert.deepEqual(clauseSpan(["Turnover must be at least", "INR 25 LAKH"], 0), {
    excerpt: "Turnover must be at least\nINR 25 LAKH",
    lineEnd: 2,
  });
  assert.deepEqual(clauseSpan(["Submit proof for", "a minimum of two projects."], 0), {
    excerpt: "Submit proof for\na minimum of two projects.",
    lineEnd: 2,
  });
});

test("keeps independent labelled or numbered clauses and empty lines separate", () => {
  for (const following of ["EMD: Upload the receipt.", "TECHNICAL ELIGIBILITY", "2. Upload the receipt.", "(b) Upload the receipt.", "viii. Upload the receipt.", "  "]) {
    assert.deepEqual(clauseSpan(["Turnover:", following], 0), { excerpt: "Turnover:", lineEnd: 1 });
  }
});

test("preserves wrapped list introductions and ampersand-linked requirements", () => {
  assert.deepEqual(clauseSpan([
    "Keep the technical and financial proposals in separate",
    "folders as follows: -",
    "1. Technical proposal.",
  ], 0), {
    excerpt: "Keep the technical and financial proposals in separate\nfolders as follows: -",
    lineEnd: 2,
  });
  assert.deepEqual(clauseSpan([
    "Submit proof of the tender fee &",
    "Earnest money deposit receipt.",
  ], 0), {
    excerpt: "Submit proof of the tender fee &\nEarnest money deposit receipt.",
    lineEnd: 2,
  });
  assert.deepEqual(clauseSpan(["Submit proof of the tender fee &", "vi. Attach procurement approval."], 0), {
    excerpt: "Submit proof of the tender fee &",
    lineEnd: 1,
  });
  assert.deepEqual(clauseSpan(["Submit proof of the tender fee &", "registration: provide a certificate."], 0), {
    excerpt: "Submit proof of the tender fee &",
    lineEnd: 1,
  });
});
