import { describe, expect, it } from "vitest";
import samples from "./fixtures/scope.json";
import { analyzeLocal } from "../lib/pipeline";
import { lookupCode } from "../lib/rules";
import { verifyStatements } from "../lib/verify";
import type { CaseInput } from "../lib/types";

const get = (id: string) => samples.find(sample => sample.id === id)!;
const bundle = get("DEMO-006");
function withCodes(printed: string): CaseInput {
  return { ...bundle, denialText: bundle.denialText.replace("CARC: CO-97\nRARC: N130", printed) };
}

describe("bundling and primary adjustment selection", () => {
  it.each(["97", "236"])("uses the bundling rule for CARC %s", code => {
    const packet = analyzeLocal(withCodes("CARC: CO-" + code));
    expect(lookupCode(code)?.source).toBe("https://x12.org/codes/claim-adjustment-reason-codes");
    expect(packet).toMatchObject({ category: "bundling", outcome: "draft", nextAction: { kind: "prepare-appeal" } });
    expect(packet.policyIds).toContain("R17");
    expect(packet.letter.some(s => s.citations.includes("R17"))).toBe(true);
    expect(packet.evidence).toEqual([{label:"Line-item remittance",present:true},{label:"Service documentation",present:false}]);
    expect(verifyStatements(packet.letter, packet.sources)).toEqual([]);
  });
  it("gives the primary CARC control and explains it when a different-category remark appears first", () => {
    const packet = analyzeLocal(withCodes("RARC: M51\nCARC: CO-236"));
    expect(packet.fields.denialCodes.value).toEqual(["M51","236"]);
    expect(packet.category).toBe("bundling");
    expect(packet.letter.some(s => s.text.includes(lookupCode("236")!.text))).toBe(true);
  });
  it("recognizes differently scoped primary reasons in a compact list", () => {
    const packet = analyzeLocal(withCodes("CARCs: 97, 197"));
    expect(packet).toMatchObject({ category:null, outcome:"review", letter:[], nextAction:{kind:"separate-reasons"} });
    expect(packet.nextAction!.citations).toContain("R18");
  });
  it("explains compatible primary adjustments together", () => {
    const packet = analyzeLocal(withCodes("CARC: CO-97 / CO-236"));
    expect(packet.outcome).toBe("draft");
    const reason = packet.letter.find(s=>s.citations.includes("C32"))!;
    expect(reason.citations).toContain("C33");
    expect(reason.text).toContain(lookupCode("236")!.text);
  });
  it.each(["RARC: M51","CARC: 97, B15","CARC: 999"])("holds unsupported combinations: %s", reason => {
    const packet = analyzeLocal(withCodes(reason));
    expect(packet).toMatchObject({category:null, outcome:"review", letter:[], nextAction:{kind:"specialist-review"}});
    for (const id of packet.nextAction!.citations) expect(packet.sources.some(s=>s.id===id)).toBe(true);
  });
  it("requires a primary adjustment on the denial notice", () => {
    const input = withCodes("");
    const packet = analyzeLocal({...input, claimText:input.claimText+"\nCARC: CO-97"});
    expect(packet.fields.denialCodes.value).toBeNull();
    expect(packet).toMatchObject({category:null, outcome:"review", letter:[], nextAction:{kind:"confirm-records"}});
  });
});

describe("internal determinations", () => {
  it.each([["DEMO-007","correct-claim","R04"],["DEMO-008","reconcile-duplicate","R05"]])(
    "routes confirmed nonappealable claim %s with a source-backed instruction", (id, kind, policy) => {
      const packet = analyzeLocal(get(id));
      expect(packet).toMatchObject({outcome:"refuse",letter:[],nextAction:{kind}});
      expect(packet.nextAction!.citations).toContain(policy);
      const finding = packet.sources.find(s=>s.id==="B1")!;
      expect(packet.nextAction!.citations).toContain(finding.id);
      expect(get(id).claimText).toContain(finding.text);
    });
  it.each(["DEMO-004","DEMO-005"])("keeps an ordinary disputed case %s on the appeal path", id => {
    expect(analyzeLocal(get(id)).nextAction?.kind).toBe("prepare-appeal");
  });
  it("never treats the payer's claim of duplication as internal confirmation", () => {
    const sample = get("DEMO-004");
    const packet = analyzeLocal({...sample,denialText:sample.denialText+"\nDuplicate determination: confirmed same service as original paid claim."});
    expect(packet.nextAction?.kind).toBe("prepare-appeal");
  });
  it.each(["Coding determination: original coding confirmed correct.","Coding determination: verification pending."])(
    "holds a contradictory or unresolved finding", extra => {
      const sample=get("DEMO-007");
      const packet=analyzeLocal({...sample,claimText:sample.claimText+"\n"+extra});
      expect(packet).toMatchObject({outcome:"review",letter:[],nextAction:{kind:"confirm-records"}});
    });
  it("distinguishes an expired first-level appeal from the corrected claim process", () => {
    const packet=analyzeLocal({...get("DEMO-007"),asOf:"2027-04-01"});
    expect(packet.nextAction?.kind).toBe("correct-claim");
    expect(packet.issues.join(" ")).toMatch(/window closed/i);
    expect(packet.nextAction?.instructions.join(" ")).toMatch(/correction process and its deadline/);
  });
});
