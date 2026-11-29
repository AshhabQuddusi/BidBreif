import { analyzeTender } from "../lib/analyze.mjs";
import { defaultModel, localClassifier } from "../lib/model.mjs";
import { fixtures } from "./fixtures.mjs";

function score(fixture, { items, deadlineConflict, modelRuns, modelCoverage }, milliseconds) {
  const gold = new Set(fixture.gold.map(tuple => tuple.join(":")));
  const goldLocations = new Set(fixture.gold.map(tuple => tuple.slice(0, 3).join(":")));
  const predictions = items.map(item => [item.file, item.page, item.line, item.kind].join(":"));
  const correct = predictions.filter(key => gold.has(key)).length;
  const correctLocations = items.filter(item => goldLocations.has([item.file, item.page, item.line].join(":"))).length;
  const grounded = items.filter(item => {
    const file = fixture.documents[item.file];
    const lines = file?.pages[item.page - 1]?.split(/\r?\n/);
    return file?.name === item.document &&
      lines?.slice(item.line - 1, item.lineEnd ?? item.line).map(line => line.trim()).join("\n") === item.excerpt;
  }).length;
  return {
    id: fixture.id,
    set: fixture.set,
    correct,
    correctLocations,
    predicted: predictions.length,
    expected: gold.size,
    grounded,
    deadlineWarningCorrect: deadlineConflict === fixture.deadlineConflict,
    modelRuns,
    modelCoverage,
    modelSuggestions: items.filter(item => item.origin === "Model suggestion").map(({ id, kind }) => ({ id, kind })),
    milliseconds: Math.round(milliseconds),
    missed: [...gold].filter(key => !predictions.includes(key)),
    unexpected: predictions.filter(key => !gold.has(key)),
  };
}

async function run(classify) {
  const cases = [];
  for (const fixture of fixtures) {
    const start = performance.now();
    cases.push(score(fixture, await analyzeTender(fixture.documents, classify), performance.now() - start));
  }
  const sum = (rows, key) => rows.reduce((total, run) => total + run[key], 0);
  function summarize(rows) {
    const correct = sum(rows, "correct");
    const correctLocations = sum(rows, "correctLocations");
    const predicted = sum(rows, "predicted");
    const expected = sum(rows, "expected");
    return {
      cases: rows.length, correct, predicted, expected,
      precision: predicted ? Number((correct / predicted).toFixed(3)) : null,
      recall: expected ? Number((correct / expected).toFixed(3)) : null,
      locationPrecision: predicted ? Number((correctLocations / predicted).toFixed(3)) : null,
      locationRecall: expected ? Number((correctLocations / expected).toFixed(3)) : null,
      exactCitations: sum(rows, "grounded"),
      correctDeadlineWarnings: rows.filter(row => row.deadlineWarningCorrect).length,
      successfulModelBatches: sum(rows, "modelRuns"),
      totalMilliseconds: sum(rows, "milliseconds"),
    };
  }
  return { allCases: summarize(cases), development: summarize(cases.filter(item => item.set === "development")), cases };
}

const base = process.env.BIDBRIEF_MODEL_URL;
const model = process.env.BIDBRIEF_MODEL_NAME || defaultModel;
const baseline = await run();
const live = base ? await run(localClassifier(base, model)) : null;
console.log(JSON.stringify({
  dataset: "synthetic Indian tender development passages",
  citationMethod: "Exact trimmed text at the claimed document, page and source line range",
  classificationMethod: "Exact file/page/line/category match against authored gold",
  retrievalMethod: "Exact file/page/line match, independent of category",
  baseline,
  ...(live ? { model, live } : { model: null, note: "Set BIDBRIEF_MODEL_URL to evaluate the local model." }),
}, null, 2));
if (live && (live.allCases.successfulModelBatches === 0 ||
    live.cases.some(({ modelCoverage }) => modelCoverage.reviewed < modelCoverage.candidates))) {
  process.exitCode = 1;
}
