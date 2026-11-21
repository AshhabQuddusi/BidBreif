import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import inputs from "./fixtures/inputs.json";
import answers from "./fixtures/truth.json";
import { analyzeLocal } from "../lib/pipeline";
import type { CaseInput, Packet } from "../lib/types";
import { report } from "./report";
import { scoreCase, type Gold, type Result } from "./score";

async function main() {
  const flags = new Set(process.argv.slice(2));
  for (const flag of flags) if (!["--live","--development"].includes(flag)) throw new Error("Unknown evaluation option: " + flag);
  const live = flags.has("--live");
  if (live && existsSync(".env.local")) process.loadEnvFile(".env.local");
  if (live && !["ANTHROPIC_API_KEY","ANTHROPIC_EXTRACT_MODEL","ANTHROPIC_DRAFT_MODEL"].every(k => process.env[k]?.trim())) {
    throw new Error("Live evaluation requires ANTHROPIC_API_KEY and both configured model IDs.");
  }
  const analyze: (input: CaseInput) => Promise<Packet> | Packet = live ? (await import("../lib/live")).analyzeLive : analyzeLocal;
  const result: Result = {timestamp: new Date().toISOString(), mode: live ? "live" : "local", scope: flags.has("--development") ? "development" : "all", cases: []};
  const byId = new Map(inputs.map(input => [input.id, input]));
  for (const gold of answers as Gold[]) {
    if (result.scope === "development" && gold.split !== "development") continue;
    const sample = byId.get(gold.id);
    if (!sample) throw new Error("Missing evaluation packet " + gold.id);
    const input = {denialText: sample.denialText, claimText: sample.claimText, asOf: sample.asOf};
    let packet: Packet | null = null, issue: string | undefined;
    try { packet = await analyze(input); }
    catch (error) { issue = error instanceof Error ? error.message : "Analysis failed"; }
    result.cases.push(scoreCase(gold,input,packet,issue));
  }
  mkdirSync("evals/history", {recursive:true});
  const stem = result.timestamp.replace(/[:.]/g, "-") + "-" + result.mode + "-" + result.scope;
  const serialized = JSON.stringify(result,null,2) + "\n";
  writeFileSync("evals/history/" + stem + ".json", serialized, {flag:"wx"});
  writeFileSync("evals/results.json", serialized);
  const md = report(result);
  writeFileSync("evals/report.md", md);
  console.log(md.split("## Field-level")[0]);
  console.log("History saved at evals/history/" + stem + ".json");
  if (!result.cases.length || result.cases.some(row => row.error)) process.exitCode = 1;
}
main().catch((error: Error) => {console.error(error.message); process.exitCode = 1;});
