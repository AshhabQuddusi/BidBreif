import { describe, expect, it } from "vitest";
import { replaceTranscriptionLine } from "../lib/transcription";

describe("inline source transcription", () => {
  it("changes the exact single source line and keeps the other lines", () => {
    expect(replaceTranscriptionLine("Header\r\n  Billed amount: $49\r\nFooter", "Billed amount: $49", "Billed amount: $43"))
      .toBe("Header\nBilled amount: $43\nFooter");
  });
  it("requires a unique unchanged target and one replacement line", () => {
    expect(() => replaceTranscriptionLine("A\nB\nA", "A", "new")).toThrow(/full document/);
    expect(() => replaceTranscriptionLine("B", "A", "new")).toThrow(/full document/);
    expect(() => replaceTranscriptionLine("A", "A", "new\nanother")).toThrow(/one corrected source line/);
  });
});
