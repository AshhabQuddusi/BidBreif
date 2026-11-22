/** Separate challenge set for work routing. Run with pnpm exec tsx evals/scope.ts. */
import assert from "node:assert/strict";
import { analyzeLocal } from "../lib/pipeline";
import { verifyStatements } from "../lib/verify";
import type { Category, NextAction, Packet } from "../lib/types";

type Challenge = {
  id: string; name: string; notice: string[]; claim: string[]; codes: string[];
  category: Category | null; outcome: Packet["outcome"]; action: NextAction["kind"];
  policy: string | null; missing: string[];
};

// These expectations are authored independently of the corpus lookup and sample casebook.
const challenges: Challenge[] = [
  { id:"SCOPE-01", name:"Included line with one outstanding record",
    notice:["Adjustment code: 97"], claim:["Attached: Line-item remittance"], codes:["97"],
    category:"bundling",outcome:"draft",action:"prepare-appeal",policy:"R17",missing:["Service documentation"] },
  { id:"SCOPE-02", name:"Incompatible same-day combination with a leading remark",
    notice:["RARC: M51","CARC: CO-236"], claim:["Attached: Service documentation","Attached: Line-item remittance"], codes:["M51","236"],
    category:"bundling",outcome:"draft",action:"prepare-appeal",policy:"R17",missing:[] },
  { id:"SCOPE-03", name:"Bundling and authorization adjustments on one remittance",
    notice:["CARCs: 97 and 197"], claim:["Attached: Service order"], codes:["97","197"],
    category:null,outcome:"review",action:"separate-reasons",policy:null,missing:[] },
  { id:"SCOPE-04", name:"Bundling with an out-of-library adjustment",
    notice:["Adjustments: CO-236, CO-B15"], claim:["Attached: Line-item remittance"], codes:["236","B15"],
    category:null,outcome:"review",action:"specialist-review",policy:null,missing:[] },
  { id:"SCOPE-05", name:"Internal review confirms an original coding error",
    notice:["CARC: CO-4"], claim:["Coding finding: confirmed incorrect original coding.","Attached: Coding worksheet"], codes:["4"],
    category:"coding",outcome:"refuse",action:"correct-claim",policy:"R04",missing:["Service note"] },
  { id:"SCOPE-06", name:"An original paid encounter matches the disputed line",
    notice:["CARC: OA-18","RARC: N522"], claim:["Duplicate review: confirmed duplicate of the original paid claim.","Attached: Encounter log","Attached: Original remittance"],
    codes:["18","N522"],category:"duplicate",outcome:"refuse",action:"reconcile-duplicate",policy:"R05",missing:[] },
];

let failures = 0;
for (const challenge of challenges) {
  const reference = "SYN-" + challenge.id;
  const input = {
    asOf:"2026-11-21",
    denialText:["SYNTHETIC REMITTANCE","Payer: Northwind Health","Claim ref: "+reference,"Notice date: 11/06/2026",...challenge.notice].join("\n"),
    claimText:["SYNTHETIC LEDGER","Claim ref: "+reference,"DOS: 10/14/2026","CPT: 97110","ICD-10: Z09","Billed amount: $112.50",...challenge.claim].join("\n"),
  };
  try {
    const packet = analyzeLocal(input);
    assert.deepEqual(packet.fields.denialCodes.value, challenge.codes, "notice codes and order");
    assert.equal(packet.category, challenge.category, "primary category");
    assert.equal(packet.outcome, challenge.outcome, "disposition");
    assert.equal(packet.nextAction?.kind, challenge.action, "clerk action");
    assert.equal(packet.deadline, "2027-01-05", "fictional payer deadline");
    assert.deepEqual(packet.evidence.filter(e=>!e.present).map(e=>e.label),challenge.missing,"missing evidence");
    assert.ok(packet.nextAction.instructions.length && packet.nextAction.citations.length,"action instructions and citations");
    for (const id of packet.nextAction.citations) assert.ok(packet.sources.some(s=>s.id===id),"action citation "+id);
    if (challenge.policy) assert.ok(packet.policyIds.includes(challenge.policy),"applicable policy");
    if (challenge.outcome === "draft") {
      assert.deepEqual(verifyStatements(packet.letter,packet.sources),[],"draft source check");
      assert.ok(packet.letter.some(s=>s.citations.includes(challenge.policy!)),"controlling rule cited");
    } else assert.equal(packet.letter.length,0,"no appeal generated");
    console.log("PASS", challenge.id, challenge.name, "->", packet.nextAction.kind);
  } catch (error) {
    failures++;
    console.error("FAIL", challenge.id, error instanceof Error ? error.message : "Unknown error");
  }
}
console.log("Local scope evaluation:", challenges.length - failures, "/", challenges.length, "cases passed.");
if (failures) process.exitCode = 1;
