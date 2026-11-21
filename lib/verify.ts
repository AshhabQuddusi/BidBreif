import type { Source, Statement } from "./types";

function quantities(text: string): string[] {
  return (text.replace(/(\d),(?=\d{3}\b)/g, "$1").match(/\b\d+(?:\.\d+)?\b/g) ?? []).map(value=>String(Number(value)));
}

export function verifyStatements(letter: Statement[], sources: Source[]): string[] {
  if (!letter.length) return ["The draft has no supported statements."];
  const issues: string[] = [];
  const byId = new Map(sources.map(source=>[source.id, source]));
  for (const [i, statement] of letter.entries()) {
    const cited = statement.citations.map(id=>byId.get(id));
    const prefix = "Paragraph " + (i + 1) + ": ";
    if (!statement.text.trim() || !cited.length || cited.some(source=>!source)) {
      issues.push(prefix + "supply text and valid source references.");
      continue;
    }
    const support = cited.map(source=>source!.title + "\n" + source!.text).join("\n");
    const allowed = new Set(quantities(support));
    if (quantities(statement.text).some(number=>!allowed.has(number))) issues.push(prefix + "a number differs from the cited material.");
    const dates = statement.text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
    if (dates.some(date=>!support.includes(date))) issues.push(prefix + "the cited material does not contain this date.");
    const identifiers = statement.text.match(/\b(?:[A-Z]{2,}-[A-Z0-9-]*\d[A-Z0-9-]*|[A-Z]\d[A-Z0-9]\.[A-Z0-9]{1,4})\b/g) ?? [];
    if (identifiers.some(id=>!support.toUpperCase().includes(id))) issues.push(prefix + "a claim or diagnosis identifier differs from the source.");
  }
  return issues;
}
