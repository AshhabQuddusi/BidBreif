import { fieldLabels, type FieldKey, type Packet, type Source, type Statement } from "./types";

export type AppealCover = {
  title: string;
  status: "draft" | "reviewed";
  claimRef: string;
  payer: string;
  deadline: string | null;
  reviewedBy: string;
  asOf: string;
  evidence: Packet["evidence"];
  unresolved: string[];
  sources: Source[];
};

function selectSources(packet: Packet, citations: string[]): Source[] {
  const remaining = new Set(citations);
  if (packet.deadline) remaining.add("D01");
  return packet.sources.filter(source => remaining.delete(source.id));
}

function unresolvedItems(packet: Packet): string[] {
  return [...new Set([
    ...packet.issues,
    ...packet.evidence.filter(item => !item.present).map(item => "Missing attachment · " + item.label),
  ])];
}

function payerName(packet: Packet): string {
  const { value, confidence } = packet.fields.payer;
  return confidence === "high" && typeof value === "string" && value.trim() ? value.trim() : "Unconfirmed";
}

export function appealCover(packet: Packet, letter: Statement[], claimRef: string, reviewer: string): AppealCover {
  const reviewedBy = reviewer.trim();
  const unresolved = unresolvedItems(packet);
  const reviewed = packet.outcome === "draft" && letter.length > 0 && reviewedBy.length > 0 && unresolved.length === 0;
  const title = reviewed ? "Reviewed appeal packet" :
    packet.evidence.some(item => !item.present) ? "Appeal draft — needs evidence" : "Appeal draft";

  return {
    title, status: reviewed ? "reviewed" : "draft", claimRef, payer: payerName(packet),
    deadline: packet.deadline, reviewedBy, asOf: packet.asOf, evidence: packet.evidence, unresolved,
    sources: selectSources(packet, letter.flatMap(statement => statement.citations)),
  };
}

function bibliography(sources: Source[]): string {
  return ["Source index", ...sources.map(source => [
    "[" + source.id + "] " + source.title,
    source.source,
    source.text,
  ].join("\n"))].join("\n\n");
}

export function printPacketText(cover: AppealCover, letter: Statement[]): string {
  return [
    "COUNTERFILE · SYNTHETIC RECORD",
    cover.title,
    [
      "Claim reference · " + cover.claimRef,
      "Payer · " + cover.payer,
      "Appeal deadline · " + (cover.deadline ?? "Unconfirmed"),
      "Review date · " + cover.asOf,
      "Reviewed by · " + (cover.reviewedBy || "Pending"),
    ].join("\n"),
    "Appeal letter",
    ...letter.map(statement => [statement.text, ...statement.citations.map(id => "[" + id + "]")].join(" ")),
    ["Attachment checklist", ...cover.evidence.map(item => (item.present ? "[Present] " : "[Needed] ") + item.label)].join("\n"),
    ["Unresolved items", ...(cover.unresolved.length ? cover.unresolved : ["None recorded."])].join("\n"),
    bibliography(cover.sources),
  ].join("\n\n");
}

export function formatHandoff(packet: Packet, claimRef: string, heldFields: FieldKey[] = []): string {
  const action = packet.nextAction;
  const instructions = action?.instructions ?? [];
  const unresolved = unresolvedItems(packet).filter(item => !instructions.includes(item));
  const held = [...new Set(heldFields)].map(key => {
    const field = packet.fields[key];
    const evidence = field.candidates?.length ? field.candidates : field.quote ? [field] : [];
    return [
      "Unverified field · " + fieldLabels[key],
      ...evidence.map(candidate => candidate.document + " · " + candidate.quote),
    ].join("\n");
  });

  return [
    "COUNTERFILE CASE HANDOFF · SYNTHETIC RECORD",
    [
      "Claim reference · " + claimRef,
      "Payer · " + payerName(packet),
      "Appeal deadline · " + (packet.deadline ?? "Unconfirmed"),
      "Review date · " + packet.asOf,
    ].join("\n"),
    action?.title ?? "Review case findings",
    ...instructions.map((instruction, index) => (index + 1) + ". " + instruction),
    ...(unresolved.length || held.length ? ["Unresolved items", ...unresolved, ...held] : []),
    bibliography(selectSources(packet, action?.citations ?? [])),
    "Confirm the next action with a supervisor.",
  ].join("\n\n");
}
