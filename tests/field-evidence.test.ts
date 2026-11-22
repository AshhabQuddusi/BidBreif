import { describe, expect, it } from "vitest";
import demos from "../data/demo.json";
import { extractFields } from "../lib/extract";
import { analyzeLocal } from "../lib/pipeline";

const sample = demos.find(demo => demo.id === "DEMO-001")!;

describe("field verification evidence", () => {
  it("preserves an exact malformed labelled line when the reading is unavailable", () => {
    const denialText = sample.denialText.replace(/^Denial date: .*$/m, "Denial date: [ink smear]");
    const field = extractFields({ ...sample, denialText }).denialDate;

    expect(field.value).toBeNull();
    expect(field.confidence).toBe("low");
    expect(field.candidates).toEqual([{ document: "Denial notice", quote: "Denial date: [ink smear]", value: null }]);
  });

  it("keeps competing readings first when their source excerpts would fill the evidence list", () => {
    const denialDate = sample.denialText.match(/^Denial date: (.*)$/m)![1];
    const repeatedLines = ["Denial date", "Date of denial", "Date denied", "Denied on", "Notice date", "Decision date", "Issued on"]
      .map(label => label + ": " + denialDate);
    const claimText = sample.claimText + "\nDenial date: 2026-11-19";
    const denialText = [sample.denialText, ...repeatedLines].join("\n");
    const field = extractFields({ ...sample, denialText, claimText }).denialDate;

    expect(field.value).toBeNull();
    expect(field.candidates).toHaveLength(6);
    expect(field.candidates?.slice(0, 2)).toEqual([
      { document: "Denial notice", quote: "Denial date: " + denialDate, value: denialDate },
      { document: "Claim form", quote: "Denial date: 2026-11-19", value: "2026-11-19" },
    ]);
  });

  it("shows both readings and withholds the deadline when claim references disagree even after model extraction", () => {
    const claimText = sample.claimText.replace("SYN-DEMO-001", "SYN-DEMO-002");
    const modelFields = extractFields(sample);
    const packet = analyzeLocal({ ...sample, claimText }, modelFields);

    expect(packet.fields.claimId.candidates?.map(candidate => [candidate.document, candidate.value])).toEqual([
      ["Denial notice", "SYN-DEMO-001"],
      ["Claim form", "SYN-DEMO-002"],
    ]);
    expect(packet.fields.claimId.value).toBeNull();
    expect(packet.outcome).toBe("review");
    expect(packet.deadline).toBeNull();
    expect(packet.daysRemaining).toBeNull();
    expect(packet.sources.some(source => source.id === "D01")).toBe(false);
    expect(packet.nextAction?.citations).toContain("R15");
  });

  it("presents the printed and calculated dates as a discrepancy until the source is corrected", () => {
    const denialText = sample.denialText + "\nAppeal deadline: 2027-01-04";
    const packet = analyzeLocal({ ...sample, denialText });

    expect(packet.deadlineComparison).toEqual({ printed: "2027-01-04", calculated: "2027-01-08" });
    expect(packet.deadline).toBeNull();
    expect(packet.outcome).toBe("review");

    const corrected = analyzeLocal({ ...sample, denialText: denialText.replace("2027-01-04", "2027-01-08") });
    expect(corrected.deadlineComparison).toBeUndefined();
    expect(corrected.deadline).toBe("2027-01-08");
    expect(corrected.outcome).toBe("draft");
  });

  it("holds a labelled but illegible printed deadline", () => {
    const denialText = sample.denialText + "\nAppeal deadline: [illegible]";
    const packet = analyzeLocal({ ...sample, denialText });

    expect(packet.fields.appealDeadline.candidates?.[0]?.quote).toBe("Appeal deadline: [illegible]");
    expect(packet.deadline).toBeNull();
    expect(packet.outcome).toBe("review");
  });

  it("includes a two-document denial date conflict in the sample casebook", () => {
    const packet = analyzeLocal(demos.find(demo => demo.id === "DEMO-009")!);

    expect(packet.outcome).toBe("review");
    expect(packet.deadline).toBeNull();
    expect(packet.fields.denialDate.candidates?.map(candidate => candidate.document)).toEqual(["Denial notice", "Claim form"]);
  });
});
