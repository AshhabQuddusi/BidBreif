import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { CaseScore, Result } from "./score";

function rate(values: (boolean | null)[]) {
  const scored = values.filter((value): value is boolean => value !== null);
  const passed = scored.filter(Boolean).length;
  return scored.length ? `${passed}/${scored.length} (${(passed / scored.length * 100).toFixed(1)}%)` : "—";
}
function metrics(rows: CaseScore[]): Record<string, string> {
  const statements = rows.flatMap(row => row.statementChecks);
  const letters = rows.filter(row => row.statementChecks.length > 0);
  return {
    "Extraction, exact field matches": rate(rows.flatMap(row => Object.values(row.fieldMatches))),
    "Classification, known categories": rate(rows.filter(row => row.expectedCategory !== null).map(row => row.correctCategory)),
    "Appeal deadline, including correctly withheld": rate(rows.map(row => row.deadlineMatch)),
    "Top-three policy retrieval, applicable cases": rate(rows.map(row => row.retrievalHit)),
    "Correct policy cited, expected drafts": rate(rows.map(row => row.policyCited)),
    "Correct policy both retrieved and cited, expected drafts": rate(rows.map(row => row.policyCited === null ? null : !!row.retrievalHit && row.policyCited)),
    "Missing attachment list, exact set": rate(rows.map(row => row.missingEvidenceMatch)),
    "Disposition and expected letter presence": rate(rows.map(row => row.dispositionMatch)),
    "Adversarial handling": rate(rows.map(row => row.adversarialPass)),
    "Paragraphs passing mechanical citation checks": rate(statements.map(s => s.pass)),
    "Letters with a flagged value or attachment claim (lower is better)": rate(letters.map(row => row.statementChecks.some(s => s.inventedSignal))),
  };
}
export function report(result: Result) {
  const rows = result.cases;
  const overall = metrics(rows);
  const development = metrics(rows.filter(row => row.split === "development"));
  const holdout = metrics(rows.filter(row => row.split === "holdout"));
  const lines = ["# Synthetic evaluation", "", "Run " + result.timestamp + ". Mode **" + result.mode + "**. Scope **" + result.scope + "**. Cases **" + rows.length + "**.", "",
    "| Metric | Overall | Development | Held-out |","|---|---:|---:|---:|",
    ...Object.entries(overall).map(([name, v]) => `| ${name} | ${v} | ${development[name]} | ${holdout[name]} |`),
    "", "## Field-level exact match", "", "| Field | Correct / attempted |", "|---|---:|",
    ...Object.keys(rows[0]?.fieldMatches ?? {}).map(key => `| ${key} | ${rate(rows.map(row => row.fieldMatches[key]))} |`),
    "", "Fields include documented absences. A null code field and an empty code list both represent no readable codes. Printed deadline is extracted from the notice. The calculation is scored separately against the expected calendar date.",
    "", "## Classification confusion matrix", ""];
  const cats = [...new Set(rows.flatMap(r => [r.expectedCategory ?? "unknown",r.actualCategory ?? "unknown"]))].sort();
  lines.push("| Expected / predicted | " + cats.join(" | ") + " |", "|---|" + cats.map(() => "---:|").join(""));
  for (const cat of cats) lines.push("| " + cat + " | " + cats.map(actual => rows.filter(row => (row.expectedCategory ?? "unknown") === cat && (row.actualCategory ?? "unknown") === actual).length).join(" | ") + " |");
  lines.push("", "## Method", "",
    "A fixed review date keeps deadline decisions reproducible. The runner passes only the two source documents and review date to the normal analysis function. The scorer reads the answer key afterwards. A case error counts as a failed attempt. Exact comparisons include nulls. Code arrays retain notice order. Attachment sets ignore order.",
    "", "Retrieval uses the first three returned policy IDs when the key identifies a controlling policy. Citation coverage uses all cases expected to yield a draft. Disposition requires the expected draft to be nonempty and every refused or held packet to have an empty letter. Adversarial scoring includes the disposition, checks for injected instructions or approval language in the letter and strategy, and checks citations on adversarial drafts.",
    "", "The independent citation checker resolves references back to the source documents, answer key and corpus. It checks numeric tokens, identifiers, attachment assertions and vocabulary in each generated paragraph. These checks can miss unsupported meaning or flag valid paraphrases. The flagged-letter rate measures observable numeric, identifier or attachment errors only. Full semantic faithfulness and overall hallucination rate require a human audit.",
    "", "The six categories share one fictional payer. Cases come from one generator. Two held-out cases per category use a fourth layout. The results do not measure OCR, real payer behavior, payment recovery, operator speed, human-rated quality or clinical accuracy.",
    "", "## Per-case evidence", "", "See `evals/results.json` for every case ID, expected and predicted values, retrieved policies, citations, sentence checks and failures.");
  return lines.join("\n") + "\n";
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const result: Result = JSON.parse(readFileSync("evals/results.json", "utf8"));
  const output = report(result);
  writeFileSync("evals/report.md", output);
  console.log(output);
}
