import assert from "node:assert/strict";
import test from "node:test";
import { demo } from "../demo.mjs";
import recorded from "../eval/practice-run.json" with { type: "json" };

const endpoint = process.env.BIDBRIEF_MODEL_URL;
delete process.env.BIDBRIEF_MODEL_URL;
const { handleApi } = await import("../lib/http.mjs");
if (endpoint !== undefined) process.env.BIDBRIEF_MODEL_URL = endpoint;

async function analyze(documents) {
  const response = await handleApi(new Request("http://localhost/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documents }),
  }));
  assert.equal(response.status, 200);
  return response.json();
}

test("distinguishes exact practice replay from changed documents", async () => {
  const practice = await analyze(demo.documents);
  assert.equal(practice.engine, "Recorded " + recorded.model + " run");
  assert.equal(practice.modelRuns, 0);
  assert.ok(practice.items.some(item => item.origin === "Model suggestion" && item.kind === "authority"));
  const changed = structuredClone(demo.documents);
  changed[0].pages[0] += "\nThe address is available in the tender.";
  const rerun = await analyze(changed);
  assert.equal(rerun.engine, "Text checks");
  assert.equal(rerun.modelRuns, 0);
  assert.ok(rerun.items.every(item => item.origin === "Text match"));
});

test("analyzes pasted tender text without a connection to a model", async () => {
  const result = await analyze([{ name: "Pasted tender", pages: ["Registration: Supply your GST certificate."] }]);
  assert.equal(result.engine, "Text checks");
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].excerpt, "Registration: Supply your GST certificate.");
});
