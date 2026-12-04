import { createHash } from "node:crypto";
import { demo } from "../demo.mjs";
import recorded from "../eval/practice-run.json" with { type: "json" };
import { analyzeTender, labels } from "./analyze.mjs";
import { documentCoverage } from "./coverage.mjs";
import { defaultModel, localClassifier } from "./model.mjs";

const modelName = process.env.BIDBRIEF_MODEL_NAME || defaultModel;
const endpoint = process.env.BIDBRIEF_MODEL_URL;
const classify = endpoint ? localClassifier(endpoint, modelName) : undefined;
const hash = documents => createHash("sha256").update(JSON.stringify(documents)).digest("hex");
const recordedPractice = hash(demo.documents) === recorded.inputSha256 ? recorded : null;
const maxPdf = 4 * 1024 * 1024;
const maxText = 45_000;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (status, data) => Response.json(data, { status, headers });
const tooLarge = () => Object.assign(new Error("The upload exceeds the size limit."), { status: 413 });

async function readBody(request, limit) {
  if (Number(request.headers.get("content-length")) > limit) throw tooLarge();
  if (!request.body) throw new Error("Add a document before continuing.");
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return Buffer.concat(chunks, length);
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
}

function checkedDocuments(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 4) throw new Error("Add a tender and up to three corrigenda.");
  let size = 0;
  return value.map(item => {
    if (typeof item?.name !== "string" || !item.name.trim() || item.name.length > 140 ||
        !Array.isArray(item.pages) || item.pages.length < 1 || item.pages.length > 12 ||
        item.pages.some(page => typeof page !== "string") || !item.pages.some(page => page.trim())) {
      throw new Error("Each document needs a name, up to 12 pages, and text on at least one page.");
    }
    size += item.pages.reduce((sum, page) => sum + page.length, 0);
    if (size > maxText) {
      const error = new Error("Review up to 45,000 characters of tender and corrigendum text per run.");
      error.code = "textLimit";
      throw error;
    }
    return { name: item.name.trim(), pages: item.pages };
  });
}

let analyzing = false;

export async function handleApi(request) {
  const url = new URL(request.url);
  const { pathname } = url;
  try {
    if (request.method === "GET" && pathname === "/api/demo") {
      return json(200, { ...demo, labels, model: classify ? modelName : null, recordedModel: recordedPractice?.model ?? null });
    }
    const origin = request.headers.get("origin");
    if (request.method === "POST" && origin && new URL(origin).host !== url.host) {
      return json(403, { error: "Open BidBrief directly before sending documents." });
    }
    if (request.method === "POST" && pathname === "/api/pdf") {
      if (request.headers.get("content-type") !== "application/pdf") throw new Error("Choose a PDF file.");
      const bytes = await readBody(request, maxPdf);
      const { readPdf } = await import("./pdf.mjs");
      try {
        const pages = await readPdf(bytes, maxText);
        const [coverage] = documentCoverage([{ name: "Uploaded PDF", pages }]);
        return json(200, { pages, coverage });
      } catch (error) {
        if (error?.code === "pageLimit" || error?.code === "textLimit") {
          return json(422, { error: error.message, code: error.code });
        }
        return json(422, { error: "The PDF could not be read. Choose a PDF with selectable text." });
      }
    }
    if (request.method === "POST" && pathname === "/api/analyze") {
      if (!request.headers.get("content-type")?.startsWith("application/json")) throw new Error("Send the tender text as JSON.");
      const body = JSON.parse(await readBody(request, 512 * 1024));
      const documents = checkedDocuments(body?.documents);
      const coverage = documentCoverage(documents);
      if (!classify && recordedPractice && hash(documents) === recordedPractice.inputSha256) {
        const result = await analyzeTender(documents, async lines => {
          const ids = new Set(lines.map(line => line.id));
          return recordedPractice.suggestions.filter(item => ids.has(item.id));
        });
        return json(200, { ...result, coverage, engine: "Recorded " + recordedPractice.model + " run", modelRuns: 0 });
      }
      if (classify && analyzing) return json(429, { error: "BidBrief is reviewing another draft. Try again shortly." });
      analyzing = true;
      try {
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]);
        const result = await analyzeTender(documents, classify && (lines => classify(lines, signal)));
        return json(200, { ...result, coverage });
      } finally {
        analyzing = false;
      }
    }
    return json(404, { error: "Page not found." });
  } catch (error) {
    return json(error?.status === 413 ? 413 : 400, {
      error: error instanceof Error ? error.message : "Unable to read the request.",
      ...(error?.code === "textLimit" ? { code: error.code } : {}),
    });
  }
}
