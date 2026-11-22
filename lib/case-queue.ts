import { z } from "zod";
import { checkDocuments, scanSensitive } from "./intake";
import { fieldLabels, type FieldKey, type Packet } from "./types";

export const queuePrefix = "counterfile.case.v1.";
export const queueStages = ["intake", "needs-review", "awaiting-evidence", "ready-for-review", "reviewed", "closed"] as const;
export type QueueStage = typeof queueStages[number];
export const stageLabels: Record<QueueStage, string> = {
  intake: "Intake", "needs-review": "Needs review", "awaiting-evidence": "Awaiting evidence",
  "ready-for-review": "Ready for review", reviewed: "Reviewed", closed: "Closed",
};
export function validQueueDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
const date = z.string().refine(validQueueDate).nullable();
const idField = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const heldFields = z.array(z.enum(Object.keys(fieldLabels) as [FieldKey, ...FieldKey[]])).max(Object.keys(fieldLabels).length);
const schema = z.object({
  version: z.literal(1), id: idField, revision: z.number().int().positive(),
  title: z.string().trim().min(1).max(120), denialText: z.string().min(1).max(18000), claimText: z.string().min(1).max(18000),
  referenceId: idField.optional(), mode: z.enum(["local","live"]),
  claimId: z.string().max(160).nullable(), payer: z.string().max(160).nullable(), category: z.string().max(80).nullable(),
  deadline: date, outcome: z.enum(["draft","review","refuse"]).nullable(), missingEvidence: z.array(z.string().max(160)).max(50),
  stage: z.enum(queueStages), clerk: z.string().trim().max(80), notes: z.string().trim().max(600), followUp: date,
  archived: z.boolean(), updatedAt: z.iso.datetime(), unverifiedFields: heldFields.default([]),
});
export type QueueCase = z.infer<typeof schema>;
type ClerkFields = Pick<QueueCase, "clerk"|"notes"|"followUp"|"stage"|"archived">;
type Store = Pick<Storage,"getItem"|"setItem"|"key"|"length">;
export type QueueSort = "next"|"deadline"|"follow-up"|"updated"|"claim";
export type SaveQueueInput = Pick<QueueCase, "title"|"denialText"|"claimText"> & {
  id?: string; referenceId?: string; mode?: "live"|"local"; packet?: Packet; unverifiedFields?: FieldKey[];
};
const unavailable = "Browser storage is unavailable. Allow site storage in this browser and try again.";
function findingsStage(outcome: QueueCase["outcome"], missing: string[], held: FieldKey[]): QueueStage {
  if (held.length) return "needs-review";
  if (!outcome) return "intake";
  if (outcome !== "draft") return "needs-review";
  return missing.length ? "awaiting-evidence" : "ready-for-review";
}

export function caseReadyForReview(item: QueueCase): boolean {
  return findingsStage(item.outcome, item.missingEvidence, item.unverifiedFields) === "ready-for-review";
}
function browserStore(): Store {
  try { if (typeof window !== "undefined" && window.localStorage) return window.localStorage; } catch { /* Storage may be blocked by browser settings. */ }
  throw new Error(unavailable);
}
function readValue(id: string, store: Store) {
  try { return store.getItem(queuePrefix + id); } catch { throw new Error(unavailable); }
}
function parseCase(id: string, raw: string): QueueCase {
  try {
    const item = schema.parse(JSON.parse(raw));
    if (item.id === id) {
      if ((item.stage === "ready-for-review" || item.stage === "reviewed") && !caseReadyForReview(item)) {
        item.stage = findingsStage(item.outcome, item.missingEvidence, item.unverifiedFields);
      }
      return item;
    }
  } catch { /* Leave malformed or newer records in place. */ }
  throw new Error("This saved case could not be read. Its browser record has been preserved.");
}
export function loadQueueCase(id: string, store: Store = browserStore()): QueueCase | null {
  if (!idField.safeParse(id).success) return null;
  const raw = readValue(id, store);
  return raw === null ? null : parseCase(id, raw);
}
export function listQueueCases(store: Store = browserStore()): {cases: QueueCase[]; unreadable: number} {
  const cases: QueueCase[] = [];
  let unreadable = 0;
  let keys: string[];
  try { keys = Array.from({length:store.length}, (_, i) => store.key(i) ?? ""); } catch { throw new Error(unavailable); }
  for (const key of keys) {
    if (!key.startsWith(queuePrefix)) continue;
    const id = key.slice(queuePrefix.length);
    const raw = readValue(id, store);
    if (raw === null) continue;
    try { cases.push(parseCase(id, raw)); } catch { unreadable++; }
  }
  return {cases, unreadable};
}
function persist(item: QueueCase, store: Store) {
  const checked = schema.safeParse(item);
  if (!checked.success) throw new Error("Check the case title, follow-up date and text lengths before saving.");
  if (scanSensitive([item.title, item.clerk, item.notes].join("\n"))) throw new Error("Replace phone or Social Security numbers with synthetic details before saving.");
  try { store.setItem(queuePrefix + item.id, JSON.stringify(checked.data)); }
  catch { throw new Error("The browser could not save this case. Check that site storage is allowed and has space, then retry."); }
  return checked.data;
}
export function saveQueueCase(input: SaveQueueInput, store: Store = browserStore()): QueueCase {
  checkDocuments(input.denialText,input.claimText);
  const previous = input.id ? loadQueueCase(input.id, store) : null;
  if (input.id && !previous) throw new Error("The saved case could not be found in this browser.");
  const docsChanged = !!previous && (input.denialText !== previous.denialText || input.claimText !== previous.claimText || input.referenceId !== previous.referenceId);
  const priorAnalysis = docsChanged ? null : previous;
  const packet = input.packet;
  const unverifiedFields = [...new Set(input.unverifiedFields ?? previous?.unverifiedFields ?? [])];
  const missingEvidence = packet ? packet.evidence.filter(e => !e.present).map(e => e.label).sort() : priorAnalysis?.missingEvidence ?? [];
  const outcome = packet?.outcome ?? priorAnalysis?.outcome ?? null;
  const analysisChanged = !previous || docsChanged || outcome !== previous.outcome ||
    JSON.stringify(missingEvidence) !== JSON.stringify(previous.missingEvidence) ||
    JSON.stringify(unverifiedFields) !== JSON.stringify(previous.unverifiedFields);
  const suggested = findingsStage(outcome, missingEvidence, unverifiedFields);
  const fieldText = (key: "claimId"|"payer") => {
    if (!packet) return priorAnalysis?.[key] ?? null;
    const field = packet.fields[key];
    return field.confidence === "high" && typeof field.value === "string" ? field.value : null;
  };
  return persist({
    version: 1, id: previous?.id ?? crypto.randomUUID(), revision: (previous?.revision ?? 0) + 1,
    title: input.title, denialText: input.denialText, claimText: input.claimText, referenceId: input.referenceId,
    mode: input.mode ?? packet?.mode ?? previous?.mode ?? "local", claimId: fieldText("claimId"), payer: fieldText("payer"),
    category: packet ? packet.category : priorAnalysis?.category ?? null,
    deadline: packet ? packet.deadline : priorAnalysis?.deadline ?? null, missingEvidence, outcome,
    stage: analysisChanged ? suggested : previous.stage,
    clerk: previous?.clerk ?? "", notes: previous?.notes ?? "", followUp: previous?.followUp ?? null,
    archived: previous?.archived ?? false, updatedAt: new Date().toISOString(), unverifiedFields,
  },store);
}
export function updateQueueCase(id: string, changes: Partial<ClerkFields>, expectedRevision?: number, store: Store = browserStore()): QueueCase {
  const current = loadQueueCase(id, store);
  if (!current) throw new Error("This case is no longer available in this browser.");
  if (expectedRevision !== undefined && current.revision !== expectedRevision) throw new Error("Another tab updated this case. Close the editor and reopen it to see the latest version.");
  if ((changes.stage === "ready-for-review" || changes.stage === "reviewed") && !caseReadyForReview(current)) {
    throw new Error(current.unverifiedFields.length ? "Resolve the source verification hold before changing this stage." :
      "Open the case and complete its evidence and analysis before changing this stage.");
  }
  return persist({...current,...changes,revision:current.revision+1,updatedAt:new Date().toISOString()}, store);
}
export function setQueueStage(id: string, stage: QueueStage, store: Store = browserStore()): QueueCase {
  return updateQueueCase(id,{stage},undefined,store);
}
export function visibleQueueCases(cases: QueueCase[], query: string, stage: QueueStage|"all", archived: boolean, sort: QueueSort): QueueCase[] {
  const term = query.trim().toLowerCase();
  const subset = cases.filter(c => c.archived === archived && (stage === "all" || c.stage === stage) &&
    [c.title,c.claimId,c.payer,c.category,c.clerk,c.notes].some(value => value?.toLowerCase().includes(term)));
  function sortDate(c: QueueCase): string {
    const dates = sort === "follow-up" ? [c.followUp] : sort === "deadline" ? [c.deadline] : [c.deadline,c.followUp];
    return dates.filter((d): d is string => !!d).sort()[0] ?? "9999-99-99";
  }
  return subset.sort((a,b) => {
    const first = sort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : sort === "claim" ?
      (a.claimId || a.title).localeCompare(b.claimId || b.title, "en", {numeric:true}) : sortDate(a).localeCompare(sortDate(b));
    return first || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
  });
}
