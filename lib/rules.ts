import MiniSearch from "minisearch";
import corpus from "../data/corpus/chunks.json";
import type { Category, Chunk } from "./types";

const chunks = corpus as Chunk[];
const policies = chunks.filter(chunk => chunk.kind === "policy");
const search = new MiniSearch({ fields: ["category", "title", "text", "code"], storeFields: ["category"] });
search.addAll(policies);

export function lookupCode(code: string): Chunk | null {
  const bare = code.toUpperCase().replace(/^(?:CO|OA|PR|PI|CR)[- ]*/, "").trim();
  return chunks.find(chunk => chunk.kind === "code" && chunk.code === bare) ?? null;
}

export function classifyCodes(codes: string[]) {
  const definitions = codes.map(lookupCode);
  // RARCs supply context. A remark alone cannot establish which payment adjustment was applied.
  const primary = definitions.filter((chunk): chunk is Chunk => chunk?.codeSystem === "CARC");
  const categories = [...new Set(primary.flatMap(chunk => chunk.category === "general" ? [] : [chunk.category]))];
  const unknown = codes.filter((_, index) => !definitions[index]);
  const category = !unknown.length && categories.length === 1 ? categories[0] : null;
  return { definitions, primary, categories, unknown, category };
}

export function searchRules(query: string, category: Category, limit = 3): Chunk[] {
  const hits = search.search(query + " " + category, { boost: { category: 3, title: 2 }, prefix: true });
  const scores = new Map(hits.map(hit => [String(hit.id), hit.score]));
  return policies.filter(chunk => chunk.category === category && scores.has(chunk.id))
    .sort((a, b) => (scores.get(b.id)! - scores.get(a.id)!)).slice(0, Math.max(0, Math.min(limit, 5)));
}

export function getChunk(id: string): Chunk {
  const item = chunks.find(chunk => chunk.id === id);
  if (!item) throw new Error("Unknown source reference.");
  return item;
}

export function isoDate(raw: string): string | null {
  const input = raw.trim();
  const numeric = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = numeric ? [numeric[3], numeric[1].padStart(2, "0"), numeric[2].padStart(2, "0")].join("-") : input;
  const named = /^([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/i.exec(iso);
  if (named) {
    const months = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
    const month = months.indexOf(named[1].slice(0, 3).toLowerCase()) + 1;
    return month ? isoDate([named[3], String(month).padStart(2,"0"), named[2].padStart(2,"0")].join("-")) : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const time = Date.parse(iso + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === iso ? iso : null;
}

export function calcDeadline(denialDate: string): string | null {
  const date = isoDate(denialDate);
  if (!date) return null;
  return new Date(Date.parse(date + "T00:00:00Z") + 60 * 86_400_000).toISOString().slice(0, 10);
}
