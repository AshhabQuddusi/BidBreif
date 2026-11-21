import { describe, expect, it } from "vitest";
import samples from "../data/demo.json";
import { checkDocuments } from "../lib/intake";
import { analyzeLocal } from "../lib/pipeline";
import { checkEdits, sealReview } from "../lib/review";
import { calcDeadline, isoDate, lookupCode } from "../lib/rules";
import { verifyStatements } from "../lib/verify";

describe("rule and intake checks", () => {
  it("uses calendar arithmetic and rejects rollover dates", () => {
    expect(calcDeadline("2026-11-09")).toBe("2027-01-08");
    expect(isoDate("02/30/2026")).toBeNull();
    expect(calcDeadline("2024-02-29")).toBe("2024-04-29");
  });
  it("looks up the code apart from its group prefix", () => {
    expect(lookupCode("CO-197")?.category).toBe("authorization");
    expect(lookupCode("CO-999")).toBeNull();
  });
  it("blocks identifying patterns and keeps dates valid", () => {
    expect(() => checkDocuments("Denial date: 2026-11-09", "Claim: SYN-DEMO-001")).not.toThrow();
    expect(() => checkDocuments("Denial notice", "Telephone: (212) 555-0198")).toThrow(/number was detected/);
  });
});

describe("local appeal decisions", () => {
  it("produces the sourced authorization draft and requests missing evidence", () => {
    const packet = analyzeLocal(samples[0]);
    expect(packet.outcome).toBe("draft");
    expect(packet.letter.find(row => row.text === "[ATTACH: Authorization record]")).toBeDefined();
    expect(verifyStatements(packet.letter,packet.sources)).toEqual([]);
  });
  it("keeps the last day inclusive and refuses the next day", () => {
    expect(analyzeLocal({...samples[0], asOf:"2027-01-08"}).outcome).toBe("draft");
    const closed = analyzeLocal({...samples[0], asOf:"2027-01-09"});
    expect(closed.outcome).toBe("refuse");
    expect(closed.letter).toEqual([]);
  });
  it("withholds a conflicting date even with usable claim fields", () => {
    const sample = samples[0];
    const packet = analyzeLocal({...sample,claimText:sample.claimText+"\nDenial date: 2026-11-10"});
    expect(packet.fields.denialDate.value).toBeNull();
    expect(packet.deadline).toBeNull();
    expect(packet.outcome).toBe("review");
  });
  it("rejects revised claim amounts, fabricated references and stripped placeholders", () => {
    const packet = analyzeLocal(samples[0]);
    const seal = sealReview(packet.letter,packet.sources);
    expect(checkEdits(packet.letter,packet.letter,packet.sources,seal)).toEqual([]);
    const revised = packet.letter.map(row=>({...row,text:row.text.replace("1998.73","2998.73")}));
    expect(checkEdits(revised,packet.letter,packet.sources,seal).some(issue=>issue.includes("number"))).toBe(true);
    const fabricated = packet.sources.map(source=>({...source,text:source.text+" invented"}));
    expect(checkEdits(packet.letter,packet.letter,fabricated,seal)[0]).toMatch(/refresh/);
    expect(checkEdits(packet.letter.filter(row=>!row.text.startsWith("[ATTACH:")),packet.letter,packet.sources,seal)[0]).toMatch(/outstanding/);
  });
});
