import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { verifyStatements } from "./verify";
import type { Source, Statement } from "./types";

const runtime = globalThis as typeof globalThis & { counterfileReviewKey?: Buffer };
const localKey = runtime.counterfileReviewKey ??= randomBytes(32);
export function sealReview(letter: Statement[], sources: Source[]): string {
  const stable = [letter.map(p=>[p.text,p.citations]),sources.map(s=>[s.id,s.title,s.text,s.source])];
  return createHmac("sha256", process.env.COUNTERFILE_REVIEW_SECRET || localKey).update(JSON.stringify(stable)).digest("hex");
}

export function checkEdits(letter: Statement[], original: Statement[], sources: Source[], seal: string): string[] {
  const expected = sealReview(original,sources);
  if (!/^[a-f0-9]{64}$/.test(seal) || !timingSafeEqual(Buffer.from(seal), Buffer.from(expected))) return ["Reopen this case to refresh its source references."];
  const issues = verifyStatements(letter,sources);
  const normalized = (s:string) => s.toLowerCase().trim().replace(/[\s“”"’]+/g, " ").replace(/[.,!?]+$/, "");
  for (const [i,p] of letter.entries()) {
    const trusted = original.some(o=>normalized(o.text) === normalized(p.text) && o.citations.every(id=>p.citations.includes(id)));
    const exactQuote = sources.some(s=>p.citations.includes(s.id) && s.text.split(/(?<=\.)\s+|\n+/).some(sentence=>normalized(sentence) === normalized(p.text)));
    if (!trusted && !exactQuote) issues.push("Paragraph " + (i+1) + ": use the verified wording or a complete sentence from a cited source.");
  }
  // Removing an outstanding attachment would conceal the condition on the draft.
  for (const p of original.filter(p=>p.text.includes("[ATTACH:"))) {
    if (!letter.some(row=>normalized(row.text) === normalized(p.text))) issues.push("Keep the outstanding attachment request " + p.text + ".");
  }
  return issues;
}
