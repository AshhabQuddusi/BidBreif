import { describe, expect, it } from "vitest";
import demos from "../data/demo.json";
import { appealCover, formatHandoff, printPacketText } from "../lib/export-packet";
import { analyzeLocal } from "../lib/pipeline";

const sample = demos.find(demo => demo.id === "DEMO-001")!;

describe("appeal packet exports", () => {
  it("labels a checked packet with missing attachments as a draft and includes the deadline proof", () => {
    const packet = analyzeLocal(sample);
    const cover = appealCover(packet, packet.letter, "SYN-DEMO-001", "  Review Clerk  ");
    const text = printPacketText(cover, packet.letter);

    expect(cover.status).toBe("draft");
    expect(cover.title).toBe("Appeal draft — needs evidence");
    expect(cover.reviewedBy).toBe("Review Clerk");
    expect(cover.unresolved).toContain("Missing attachment · Authorization record");
    expect(cover.sources.some(source => source.id === "D01")).toBe(true);
    expect(text).toContain("SYNTHETIC RECORD");
    expect(text).toContain("Appeal deadline · 2027-01-08");
    expect(text).toContain("[ATTACH: Authorization record] [A1] [R01]");
    expect(text).toContain("[D01] Calculated appeal deadline");
    expect(text).toContain("Calendar calculation · R07 and F07");
  });

  it("indexes the exact citations in the supplied letter plus the displayed deadline", () => {
    const packet = analyzeLocal(sample);
    const letter = [packet.letter[0]];
    const cover = appealCover(packet, letter, "SYN-DEMO-001", "Review Clerk");

    expect(cover.sources.map(source => source.id)).toEqual(["F01", "F03", "D01"]);
  });

  it("requires a named reviewer and all evidence before labelling an appeal packet reviewed", () => {
    const packet = analyzeLocal({ ...sample, claimText: sample.claimText + "\nAttached: Authorization record" });

    expect(appealCover(packet, packet.letter, "SYN-DEMO-001", "").status).toBe("draft");
    const cover = appealCover(packet, packet.letter, "SYN-DEMO-001", "Review Clerk");
    expect(cover.status).toBe("reviewed");
    expect(cover.title).toBe("Reviewed appeal packet");
    expect(cover.unresolved).toEqual([]);
    expect(printPacketText(cover, packet.letter)).toContain("Unresolved items\nNone recorded.");
  });

  it("puts conflicting source lines and a rule in the handoff without exporting the appeal letter", () => {
    const packet = analyzeLocal(demos.find(demo => demo.id === "DEMO-009")!);
    const text = formatHandoff({
      ...packet, letter: [{ text: "An appeal paragraph must not appear in this handoff.", citations: ["R01"] }],
    }, "SYN-DEMO-009", ["denialDate"]);

    expect(text).toContain("COUNTERFILE CASE HANDOFF · SYNTHETIC RECORD");
    expect(text).toContain("Resolve the flagged records");
    expect(text).toContain("Unverified field · Denial date");
    expect(text).toContain("Denial notice · Denial date:");
    expect(text).toContain("Claim form · Denial date:");
    expect(text).toContain("[R15] Conflicting source documents");
    expect(text).toContain("fictional provider manual");
    expect(text).not.toContain("An appeal paragraph must not appear");
    expect(text).not.toContain("[D01]");
  });
});
