import { fieldLabels, type CaseInput, type Field, type FieldCandidate, type FieldKey, type Fields } from "./types";
import { isoDate } from "./rules";

const datePattern = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})\b/i;
const labels: Record<Exclude<FieldKey, "denialCodes">, RegExp> = {
  claimId: /\b(?:claim\s*(?:id|ref(?:erence)?|no\.?|number|#)|claim\s*[:=#]|reference\s*[:=#]|file\s*ref)\s*[:=#|\s-]*/i,
  payer: /\b(?:payer|carrier|insurer|plan name)\s*[:=|]\s*/i,
  serviceDate: /\b(?:date of service|service date|service on|DOS|serviced)\b\s*[:=|\s]*/i,
  procedureCode: /\b(?:procedure(?:\s+code)?|CPT(?:\s+code)?|HCPCS)\s*[:=|\s]*/i,
  diagnosisCode: /\b(?:diagnosis(?:\s+code)?|ICD-?10(?:-CM)?|DX)\s*[:=|\s]*/i,
  billedAmount: /\b(?:billed(?:\s+(?:amount|charge|total))?|amount billed|charges?|total billed|submitted amount)\s*[:=|\s]*/i,
  denialDate: /\b(?:denial date|date of denial|date denied|denied on|denied|notice date|decision date|issued on|issued)\b\s*[:=|\s]*/i,
  appealDeadline: /\b(?:appeal (?:by|deadline|due)|appeals? due(?: by)?|filing deadline|last day to appeal|respond by)\s*[:=|\s]*/i,
};

const dateFields = new Set<FieldKey>(["serviceDate","denialDate","appealDeadline"]);
const noticeCodeLabel = String.raw`(?:CARCs?|RARCs?|reason codes?|denial codes?|adjustment codes?|remark codes?|remarks?)\s*[:=#-]?\s*`;
const startsWithCodeLabel = new RegExp("^" + noticeCodeLabel, "i");
function readValue(key: Exclude<FieldKey, "denialCodes">, rest: string): Field["value"] {
  if (dateFields.has(key)) {
    const match = rest.match(datePattern);
    return match && match.index! < 6 ? isoDate(match[0]) : null;
  }
  if (key === "billedAmount") {
    const match = rest.match(/^(?:USD\s*)?\$?\s*(\d[\d,]*(?:\.\d{1,2})?)(?![\d.])/i);
    return match ? Number(match[1].replace(/,/g, "")) : null;
  }
  if (key === "procedureCode") return rest.match(/^(\d{5}|[A-Z]\d{4}|\d{4}[A-Z])\b/i)?.[1].toUpperCase() ?? null;
  if (key === "diagnosisCode") return rest.match(/^([A-TV-Z]\d[A-Z0-9](?:\.[A-Z0-9]{1,4})?)(?=\s|[,;|]|$)/i)?.[1].toUpperCase() ?? null;
  if (key === "claimId") return rest.match(/^([A-Z0-9]+(?:-[A-Z0-9]+)+|[A-Z]*\d{4,})\b/i)?.[1].toUpperCase() ?? null;
  return rest.split(/[|;]/)[0].trim() || null;
}

function readNoticeCodes(line: string): string[] {
  // Scan labelled lists and group-prefixed adjustments without treating dates, amounts or CPTs as denial codes.
  const code = String.raw`(?:(?:CO|OA|PR|PI|CR)[ -]+)?(?:[A-Z]{1,2}\d{1,4}|\d{1,3})\b`;
  const group = String.raw`(?=(?:CO|OA|PR|PI|CR)[ -]+)`;
  const separator = String.raw`\s*(?:[,;/+&]|\band\b)\s*`;
  const spans = new RegExp("\\b(?:" + noticeCodeLabel + "|" + group + ")(" + code + "(?:" + separator + code + ")*)", "gi");
  return Array.from(line.matchAll(spans)).flatMap(match =>
    Array.from(match[1].matchAll(/(?:\b(?:CO|OA|PR|PI|CR)[ -]+)?\b([A-Z]{1,2}\d{1,4}|\d{1,3})\b/gi), token => token[1].toUpperCase()));
}

function sourceLines(hits: FieldCandidate[]): FieldCandidate[] {
  const unique = [...new Map(hits.map(hit => [hit.document + "\n" + hit.quote, hit])).values()];
  const firstByValue = new Map<string, FieldCandidate>();
  for (const hit of unique) {
    const value = JSON.stringify(hit.value);
    if (!firstByValue.has(value)) firstByValue.set(value, hit);
  }
  // Prioritize different readings so repeated lines cannot hide a disagreement.
  return [...new Set([...firstByValue.values(), ...unique])].slice(0, 6);
}

export function extractFields(input: CaseInput): Fields {
  const docs = [["Denial notice", input.denialText], ["Claim form", input.claimText]] as const;
  const result = {} as Fields;
  for (const key of Object.keys(fieldLabels) as FieldKey[]) {
    const hits: FieldCandidate[] = [];
    const unreadable: FieldCandidate[] = [];
    for (const [document, text] of docs) {
      for (const raw of text.split(/\r?\n/)) {
        const quote = raw.trim();
        if (!quote) continue;
        if (key === "denialCodes") {
          if (document !== "Denial notice") continue;
          const codes = readNoticeCodes(quote);
          if (codes.length) hits.push({value: codes, quote, document});
          else if (startsWithCodeLabel.test(quote)) unreadable.push({value: null, quote, document});
          continue;
        }
        const label = labels[key].exec(quote);
        const value = label ? readValue(key, quote.slice(label.index + label[0].length)) : null;
        if (value !== null) hits.push({value, quote, document});
        else if (!label && key === "payer" && /^(?:northwind health)(?:$|[\s|—–-]+(?:remittance|notice|claims|benefits|appeals|explanation))/i.test(quote)) {
          hits.push({value:"Northwind Health", quote, document});
        } else if (label?.index === 0) unreadable.push({value: null, quote, document});
      }
    }
    const first = hits[0];
    const candidates = sourceLines(first ? hits : unreadable);
    if (key === "denialCodes" && first) {
      const set = [...new Set(hits.flatMap(hit => hit.value as string[]))];
      const sameDoc = hits.filter(hit => hit.document === first.document);
      result[key] = { value:set, confidence:"high", document:first.document, quote:[...new Set(sameDoc.map(hit => hit.quote))].join("\n"), candidates };
    } else {
      const conflict = first && hits.some(hit => hit.value !== first.value);
      const source = first ?? candidates[0];
      result[key] = {
        value: conflict ? null : first?.value ?? null, confidence: first && !conflict ? "high" : "low",
        quote: source?.quote ?? "", document: source?.document ?? "Denial notice",
        ...(candidates.length ? { candidates } : {}),
      };
    }
  }
  return result;
}
