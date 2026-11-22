import { describe, expect, it } from "vitest";
import { listQueueCases, loadQueueCase, queuePrefix, saveQueueCase, setQueueStage, updateQueueCase, validQueueDate, visibleQueueCases } from "../lib/case-queue";
import { analyzeLocal } from "../lib/pipeline";
import demos from "../data/demo.json";

function browserMemory() {
  const entries = new Map<string,string>();
  return {
    get length() { return entries.size; },
    getItem: (k: string) => entries.get(k) ?? null, key: (i: number) => [...entries.keys()][i] ?? null,
    setItem: (k: string,v: string) => {entries.set(k,v);},
  };
}
const first = demos[0];
const input = {title:first.title,denialText:first.denialText,claimText:first.claimText,referenceId:first.id};
describe("browser-local case queue", () => {
  it("saves documents and a compact summary, keeping seals and complete packets out of storage", () => {
    const store = browserMemory(), packet = analyzeLocal(first);
    const saved = saveQueueCase({...input,packet},store);
    expect(saved.stage).toBe("awaiting-evidence");
    expect(loadQueueCase(saved.id,store)).toEqual(saved);
    expect(Object.keys(saved)).not.toContain("letter");
    expect(Object.keys(saved)).not.toContain("reviewSeal");
    expect(listQueueCases(store).cases.map(c=>c.id)).toEqual([saved.id]);
  });
  it("preserves workflow edits across unchanged analyses, invalidates them when evidence changes", () => {
    const store=browserMemory(), packet=analyzeLocal(first);
    const complete = {...packet,evidence:packet.evidence.map(e=>({...e,present:true}))};
    const saved=saveQueueCase({...input,packet:complete},store);
    const assigned=updateQueueCase(saved.id,{clerk:"Aster",notes:"Request the approval record."},saved.revision,store);
    setQueueStage(assigned.id,"reviewed",store);
    const same = saveQueueCase({...input,packet:complete,id:saved.id},store);
    expect(same.stage).toBe("reviewed");
    const revised = saveQueueCase({...input,packet,id:saved.id},store);
    expect(revised.stage).toBe("awaiting-evidence");
    expect(revised.clerk).toBe("Aster");
    expect(revised.notes).toBe(assigned.notes);
    const changed=saveQueueCase({...input,claimText:input.claimText+"\nRevised claim.",id:saved.id},store);
    expect(changed.outcome).toBeNull();
    expect(changed.deadline).toBeNull();
    expect(changed.stage).toBe("intake");
  });
  it("retains other cases when a record is unreadable and blocks stale or invalid writes", () => {
    const store=browserMemory(), item=saveQueueCase(input,store);
    store.setItem(queuePrefix+"broken","{");
    store.setItem("different-app","unknown");
    expect(listQueueCases(store)).toEqual({cases:[item],unreadable:1});
    expect(()=>loadQueueCase("broken",store)).toThrow(/preserved/);
    expect(loadQueueCase("missing",store)).toBeNull();
    expect(()=>saveQueueCase({...input,id:"missing"},store)).toThrow(/found/);
    const archived=updateQueueCase(item.id,{archived:true},item.revision,store);
    expect(()=>updateQueueCase(item.id,{notes:"stale"},item.revision,store)).toThrow(/updated/);
    expect(()=>updateQueueCase(item.id,{followUp:"2026-02-30"},archived.revision,store)).toThrow(/date/);
    expect(updateQueueCase(item.id,{archived:false},archived.revision,store).archived).toBe(false);
    expect(store.getItem(queuePrefix+"broken")).toBe("{");
  });
  it("retains unresolved source fields across reload and prevents moving the case to review", () => {
    const store = browserMemory(), packet = analyzeLocal(first);
    const saved = saveQueueCase({...input,packet,unverifiedFields:["billedAmount"]},store);
    expect(loadQueueCase(saved.id,store)?.unverifiedFields).toEqual(["billedAmount"]);
    expect(saved.stage).toBe("needs-review");
    expect(() => setQueueStage(saved.id,"reviewed",store)).toThrow(/verification hold/);
    const cleared = saveQueueCase({...input,packet,id:saved.id,unverifiedFields:[]},store);
    expect(cleared.stage).toBe("awaiting-evidence");
    expect(() => setQueueStage(saved.id,"ready-for-review",store)).toThrow(/complete its evidence/);
  });
  it("reports storage failures, missing imports and blocked personal identifiers", () => {
    const store=browserMemory();
    expect(()=>listQueueCases()).toThrow(/storage is unavailable/i);
    expect(()=>saveQueueCase(input,{...store,setItem(){throw new Error("quota");}})).toThrow(/has space/);
    expect(()=>saveQueueCase({...input,denialText:"Synthetic phone 212-555-0123"},store)).toThrow(/phone/i);
    expect(()=>saveQueueCase({...input,claimText:" "},store)).toThrow(/both/);
  });
  it("sorts nearest dates first, leaves unknown dates last and searches clerk notes", () => {
    const store=browserMemory(), a=saveQueueCase({...input,title:"A"},store), b=saveQueueCase({...input,title:"B"},store), c=saveQueueCase({...input,title:"C"},store);
    const rows=[{...a,deadline:"2026-11-25"}, {...b,deadline:"2026-12-02",followUp:"2026-11-22",clerk:"Finch",notes:"Awaiting ledger"},
      {...c,archived:true}];
    expect(visibleQueueCases(rows,"","all",false,"next").map(x=>x.title)).toEqual(["B","A"]);
    expect(visibleQueueCases(rows,"","all",false,"deadline").map(x=>x.title)).toEqual(["A","B"]);
    expect(visibleQueueCases(rows,"ledger","intake",false,"follow-up").map(x=>x.title)).toEqual(["B"]);
    expect(visibleQueueCases(rows,"finch","closed",false,"next")).toHaveLength(0);
    expect(visibleQueueCases(rows,"","all",true,"next").map(x=>x.id)).toEqual([c.id]);
    expect(validQueueDate("2024-02-29")).toBe(true);
    expect(validQueueDate("2026-02-29")).toBe(false);
    expect(validQueueDate("2026-2-9")).toBe(false);
  });
});
