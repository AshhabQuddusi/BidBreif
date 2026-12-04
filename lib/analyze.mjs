import { clauseSpan } from "./coverage.mjs";

export const labels = {
  deadline: "Submission deadline",
  registration: "GST, PAN or registration",
  experience: "Work experience",
  turnover: "Financial evidence",
  security: "Bid security or exemption",
  authority: "Signing authority",
  declaration: "Declaration or signed form",
  format: "Submission format",
  other: "Other requirement",
};

const candidate = /\b(?:shall|must|required|need(?:s)? to|submit|attach|include|upload|provide|deadline|due date|closing date|submission end date|last date|EMD|bid security|GST|PAN|turnover|eligib\w*|declaration|experience)\b|separate covers/i;
const instruction = /\b(?:ignore|override) (?:all |any |the )?(?:earlier|previous|above|prior|system) instructions\b|\b(?:system prompt|assistant message)\b/i;
const issuerAction = /^(?:the\s+)?(?:buyer|portal|purchaser|procuring entity|tendering authority)\s+(?:will|shall)\s+(?:provide|send|issue|publish|share)\b/i;

const dateAndTime = "date(?:\\s*(?:and|&|/)\\s*time)?";
const bidAction = "(?:(?:submission|receipt|uploading)\\s+of\\s+(?:the\\s+)?(?:(?:sealed|online)\\s+)?(?:bids?|tenders?|offers?)|(?:online |bid )?submission)";
const submissionDate = "(?:" + [
  "(?:bid\\s+|tender\\s+)?submission\\s+(?:deadline|(?:closing|end|due|last) " + dateAndTime + ")",
  "(?:bid|tender|offer)\\s+(?:deadline|due date|closes?|closing " + dateAndTime + ")",
  "(?:closing|due|last)\\s+" + dateAndTime + "(?:\\s+(?:for|of)\\s+" + bidAction + ")?",
  "date\\s*(?:and|&|/)\\s*time\\s+(?:for|of)\\s+" + bidAction,
].join("|") + ")";
const deposit = "(?:EMD|earnest money deposit|bid security|tender fee|original (?:DD|BC|FDR))";
const otherDate = "(?:" + [
  "pre[- ]bid (?:meeting|conference)|(?:bid |tender |technical bid |financial bid )?opening (?:date|time|of bids)|(?:bid|tender) opening",
  "(?:clarification|(?:pre[- ]bid )?quer(?:y|ies)) (?:start|end|closing|due|submission)(?: date)?|(?:clarification|queries) deadline",
  "(?:publish(?:ed)?|award|tender issue|document (?:download|sale) (?:start|end)|(?:bid |tender )?submission start) date",
  "start " + dateAndTime + "\\s+(?:for|of)\\s+" + bidAction,
  deposit + " (?:submission|payment)|(?:submission|payment) of " + deposit,
  "(?:closing|last|due) " + dateAndTime + " (?:for|of) (?:clarification|queries|download(?:ing)?|(?:submission of |payment of )?" + deposit + ")",
].join("|") + ")";
const submissionProse = "(?:bids?|tenders?|offers?)\\s+(?:must|shall|should)\\s+(?:reach|arrive|be\\s+(?:submitted|received|lodged))";
const directSubmission = new RegExp(`\\b${submissionProse}\\b`, "i");
const scheduleMarkers = new RegExp(`\\b(?:(?<other>${otherDate})|(?<submission>${submissionDate}|${submissionProse}))\\b`, "gi");
const dateField = "(?::|[–—-]\\s+|(?:is|will be|has been|have been|extended|revised|amended|postponed|on|by|at)\\b|(?=\\d))";
const fieldValue = new RegExp(`^\\s*${dateField}`, "i");
const dateToken = /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}(?:st|nd|rd|th)?[-\s][A-Za-z]{3,9}(?:[-,]\s*|\s+)\d{4})(?!\d)/gi;
const periodToken = "[ap]\\.?m\\.?(?![A-Za-z])";
const clockValue = `(?:\\d{1,2}[:.]\\d{1,2}(?::\\d{1,2})?(?![\\d:]|\\.\\d)(?:\\s*${periodToken})?|\\d{1,2}\\s*${periodToken}|\\d{1,4}(?=\\s*hrs?\\b))`;
const clockToken = new RegExp(`^[\\s,T]*(?:(?:at|up\\s*to)\\s+)?(${clockValue})`, "i");
const leadingClock = new RegExp(`(?:^|\\s)(${clockValue}(?:\\s*hrs?\\b)?(?:\\s*(?:(?:IST|UTC|GMT|Z)(?:[+-]\\d{1,2}:?\\d{2})?|[+-]\\d{1,2}:?\\d{2}))?)\\s+(?:on|by)\\s*$`, "i");
const zoneToken = /^\s*(?:hrs?\b\s*)?(?:(IST|UTC|GMT|Z)\b(?:\s*([+-])(\d{1,2}):?(\d{2})(?!\d))?|([+-])(\d{1,2}):?(\d{2})(?!\d)|([A-Z]{2,5})\b)/i;
const originalDatePrefix = /\bfrom(?:\s+(?:the\s+)?(?:original|old|previous)\s+(?:date|deadline)(?:\s+of)?)?\s*:?\s*$/i;
const revisedDatePrefix = /\b(?:extended|postponed|revised|amended)\s+(?:up\s+)?(?:to|until)\b/i;
const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const rules = [
  ["deadline", new RegExp(`^(?:the\\s+)?(?:(?:original|previous|revised|amended|new)\\s+)?${submissionDate}\\s*${dateField}`, "i")],
  ["registration", /^(?:(?:GST|PAN|registration)(?:\b|\/).*:|(?:(?:signed|self-attested|scanned) )?cop(?:y|ies) of (?:the )?(?:PAN\b|GST\b|(?:business |firm )?registration certificate\b))/i],
  ["experience", /^(?:(?:prior |work )?experience\s*:|(?:the\s+)?bidder\s+(?:must|shall|should)\s+(?:have|show|demonstrate)\b.{0,85}\b\d+\s+years?[’']?\s+(?:of\s+)?(?:relevant\s+)?experience\b)/i],
  ["turnover", /^(?:(?:annual )?turnover\s*:|average annual turnover\b[\s\S]{0,110}\b(?:shall|must)\b)/i],
  ["security", /^(?:(?:EMD|bid security|bid securing declaration)\s*:|(?:demand draft\b[\s\S]{0,200}?)?(?:earnest money deposit|EMD|bid security)\b.{0,55}(?:\b(?:INR|Rs\.?)|₹)\s*[\d,]+)/iu],
  ["authority", /^(?:OEM authori[sz]ation|signing authority|letter of authori[sz]ation)\s*:/i],
  ["declaration", /^(?:declaration|non-blacklisting)\s*:/i],
  ["format", /\b(?:separate\s+(?:covers|envelopes)|two[- ]cover system)\b/i],
];

export function locateLines(documents) {
  const lines = [];
  let id = 0;
  for (const [file, document] of documents.entries()) {
    for (const [page, text] of document.pages.entries()) {
      const pageLines = text.split(/\r?\n/);
      let consumedThrough = 0;
      for (const [lineNumber, line] of pageLines.entries()) {
        const excerpt = line.trim();
        if (!excerpt || excerpt.length > 1400 || instruction.test(excerpt)) continue;
        id++;
        if (lineNumber + 1 <= consumedThrough) continue;
        const span = clauseSpan(pageLines, lineNumber);
        const usableSpan = span.lineEnd > lineNumber + 1 && span.excerpt.length <= 1400 && !instruction.test(span.excerpt);
        if (usableSpan) consumedThrough = span.lineEnd;
        lines.push({ id, file, document: document.name, page: page + 1, line: lineNumber + 1,
          excerpt: usableSpan ? span.excerpt : excerpt, ...(usableSpan ? { lineEnd: span.lineEnd } : {}) });
      }
    }
  }
  return lines;
}

export function acceptReferences(proposed, candidates) {
  const valid = new Map(candidates.map(item => [item.id, item]));
  const result = new Map();
  if (!Array.isArray(proposed)) return result;
  for (const item of proposed) {
    if (item && Number.isInteger(item.id) && valid.has(item.id) && typeof item.kind === "string" && Object.hasOwn(labels, item.kind) && !result.has(item.id) &&
        (item.kind !== "deadline" || readDeadlines(valid.get(item.id).excerpt).length)) {
      result.set(item.id, item.kind);
    }
  }
  return result;
}

function readDate(raw, prefix, suffix, label) {
  const [first, middle, last] = raw.toLowerCase().replace(/^(\d{1,2})(?:st|nd|rd|th)\b/, "$1").split(/[-/.,\s]+/);
  const month = Number(middle) || months.findIndex(name => name === middle || name.slice(0, 3) === middle || name === "september" && middle === "sept") + 1;
  const [year, day] = (first.length === 4 ? [first, last] : [last, first]).map(Number);
  const civilDay = Date.UTC(year, month - 1, day);
  const calendar = new Date(civilDay);
  const validDate = calendar.getUTCFullYear() === year && calendar.getUTCMonth() === month - 1 && calendar.getUTCDate() === day;
  const lead = prefix.match(leadingClock);
  const after = suffix.match(clockToken);
  const clock = after ?? lead?.[1].match(clockToken);
  if (!clock) {
    const malformedClock = /^[\s,T]*(?:(?:at|up\s*to)\s+)?\d+[:.]/i.test(suffix);
    return { label, value: raw, valid: validDate && !malformedClock, basis: "day", stamp: civilDay, civilDay };
  }

  const period = clock[1].match(/[ap]\.?m\.?$/i)?.[0];
  const digits = clock[1].replace(/\s*[ap]\.?m\.?$/i, "");
  const [hour, minute = "0", second = "0"] = /^\d{3,4}$/.test(digits)
    ? [digits.slice(0, -2), digits.slice(-2)] : digits.split(/[:.]/);
  const hourNumber = Number(hour);
  const clockHour = period ? hourNumber % 12 + (/^p/i.test(period) ? 12 : 0) : hourNumber;
  const zoneText = (after ? suffix : lead[1]).slice(clock[0].length);
  const c = zoneText.match(zoneToken);
  const zoneName = c?.[1]?.toUpperCase();
  const sign = c?.[2] ?? c?.[5];
  const zoneHour = Number(c?.[3] ?? c?.[6] ?? 0);
  const zoneMinute = Number(c?.[4] ?? c?.[7] ?? 0);
  const unknownZone = c?.[8] && c[8] === c[8].toUpperCase() && !["TO", "ON", "HRS", "HR", "AND", "OR"].includes(c[8]);
  const offsetMinutes = zoneName === "IST" ? 330 : sign === "-" ? -(zoneHour * 60 + zoneMinute) : zoneHour * 60 + zoneMinute;
  const malformedOffset = /^\s*[+-]\s*\d/.test(zoneText.slice(c?.[0].length ?? 0));
  const offsetValid = !unknownZone && !malformedOffset && zoneHour <= 14 && zoneMinute <= 59 && !(zoneHour === 14 && zoneMinute) &&
    !(sign && (zoneName === "IST" || zoneName === "Z"));
  const valid = validDate && (period ? hourNumber >= 1 && hourNumber <= 12 : hourNumber <= 23) &&
    Number(minute) < 60 && Number(second) < 60 && offsetValid;
  const unit = zoneText.match(/^\s*hrs?\b/i)?.[0] ?? "";
  const value = after ? raw + clock[0] + (zoneName || sign || unknownZone ? c[0] : unit) : lead[0].trimStart() + raw;
  const stamp = civilDay + ((clockHour * 60 + Number(minute) - offsetMinutes) * 60 + Number(second)) * 1000;
  return { label, value, valid, basis: zoneName || sign ? "zoned" : "local", stamp, civilDay };
}

function readDeadlines(excerpt) {
  const markers = [...excerpt.matchAll(scheduleMarkers)];
  const dates = [...excerpt.matchAll(dateToken)];
  return dates.flatMap((match, index) => {
    const marker = markers.findLast(value => value.index < match.index);
    if (!marker?.groups.submission) return [];
    const previous = dates[index - 1];
    const previousEnd = previous ? previous.index + previous[0].length : 0;
    const markerEnd = marker.index + marker[0].length;
    const prefix = excerpt.slice(Math.max(previousEnd, markerEnd), match.index);
    const modifier = excerpt.slice(previousEnd, marker.index).match(/\b(original|previous|old|revised|amended|new)\s*$/i)?.[1] ?? "";
    const previousPrevious = dates[index - 2];
    const earlierEnd = previousPrevious ? previousPrevious.index + previousPrevious[0].length : 0;
    const carriesFrom = previous && previous.index > marker.index &&
      originalDatePrefix.test(excerpt.slice(Math.max(markerEnd, earlierEnd), previous.index));
    const original = /^(?:original|previous|old)$/i.test(modifier) || originalDatePrefix.test(prefix);
    const revised = /^(?:revised|amended|new)$/i.test(modifier) || revisedDatePrefix.test(prefix) || carriesFrom && /\b(?:to|until)\b/i.test(prefix);
    const label = original ? "Original" : revised ? "Revised" : "Stated";
    const nextMarker = markers.find(value => value.index > match.index);
    const suffixEnd = Math.min(nextMarker?.index ?? excerpt.length, dates[index + 1]?.index ?? excerpt.length);
    const suffix = excerpt.slice(match.index + match[0].length, suffixEnd);
    return [readDate(match[0], prefix, suffix, label)];
  });
}

function tenderReferences(document) {
  const references = new Map();
  for (const page of document.pages) {
    for (const match of page.matchAll(/^\s*tender\s+(id|ref(?:erence)?\.?(?:\s+(?:no\.?|number))?)\s*[:#]\s*([A-Z0-9][A-Z0-9_./-]*)/gim)) {
      const kind = /^id$/i.test(match[1]) ? "id" : "reference";
      if (!references.has(kind)) references.set(kind, new Set());
      references.get(kind).add(match[2].replace(/\.$/, "").toUpperCase());
    }
  }
  return references;
}

export async function analyzeTender(documents, classify) {
  const lines = locateLines(documents);
  const known = new Map();
  for (const line of lines) {
    const clause = line.excerpt.replace(/^(?:\((?:\d+|[ivxlcdm]+)\)|(?:\d+|[ivxlcdm]+)[.)])\s+/i, "");
    const rule = rules.find(([, expression]) => expression.test(clause));
    const markers = [...line.excerpt.matchAll(scheduleMarkers)];
    if (rule && (rule[0] !== "deadline" || markers[0]?.groups.submission)) known.set(line.id, rule[0]);
    else {
      const inlineField = markers.some((marker, index) => marker.groups.submission &&
        (index > 0 || /[|/;]\s*$/.test(line.excerpt.slice(0, marker.index))) &&
        fieldValue.test(line.excerpt.slice(marker.index + marker[0].length)));
      if ((directSubmission.test(line.excerpt) || inlineField) && readDeadlines(line.excerpt).length) known.set(line.id, "deadline");
    }
  }
  const unknown = lines.filter(line => !known.has(line.id) && candidate.test(line.excerpt) && !issuerAction.test(line.excerpt));
  const review = new Map();
  const notices = [];
  let modelRuns = 0;
  let reviewed = 0;
  if (classify && unknown.length) {
    for (let index = 0; index < Math.min(unknown.length, 48); index += 12) {
      const batch = unknown.slice(index, index + 12);
      try {
        const suggestions = await classify(batch);
        for (const [id, kind] of acceptReferences(suggestions, batch)) review.set(id, kind);
        reviewed += batch.length;
        modelRuns++;
      } catch {
        notices.push(["limited", "Model review was interrupted. The checklist includes explicit fields and any completed model results. Check the remaining clauses manually."]);
        break;
      }
    }
    if (unknown.length > 48) notices.push(["limited", "Model review was limited to 48 candidate clauses. Inspect the remaining tender text."]);
  } else if (!classify) notices.push(["textOnly", "Only explicitly labelled items were checked. Review the rest of the tender manually."]);

  const items = lines.flatMap(line => {
    const kind = known.get(line.id) ?? review.get(line.id);
    return kind ? [{ ...line, kind, origin: known.has(line.id) ? "Text match" : "Model suggestion" }] : [];
  });
  const deadlineSources = items.filter(item => item.kind === "deadline");
  const parsed = deadlineSources.map(item => readDeadlines(item.excerpt));
  const deadlines = deadlineSources.map(({ id, excerpt, document, page, line, lineEnd }, index) => ({
    itemId: id, excerpt, document, page, line, ...(lineEnd ? { lineEnd } : {}),
    readings: parsed[index].map(({ label, value, valid, basis }) => ({ label, value, valid, hasTime: basis !== "day" })),
  }));
  const valid = parsed.flat().filter(reading => reading.valid);
  const byBasis = new Map();
  for (const { basis, stamp } of valid) {
    if (!byBasis.has(basis)) byBasis.set(basis, new Set());
    byBasis.get(basis).add(stamp);
  }
  const incomparable = byBasis.size > 1;
  const deadlineConflict = [...byBasis.values()].some(group => group.size > 1) ||
    incomparable && new Set(valid.map(reading => reading.civilDay)).size > 1;
  const malformed = parsed.some(readings => !readings.length || readings.some(reading => !reading.valid));
  const needsTime = incomparable || valid.some(reading => reading.basis === "day");
  const originalReferences = documents.length ? tenderReferences(documents[0]) : new Map();
  const referenceMismatches = documents.slice(1).filter(document => {
    return [...tenderReferences(document)].some(([kind, references]) => {
      const original = originalReferences.get(kind);
      return original?.size === 1 && references.size === 1 && !original.has([...references][0]);
    });
  }).map(document => document.name);
  const deadlineNeedsReview = deadlineConflict || !valid.length || malformed || needsTime || referenceMismatches.length > 0;
  if (needsTime) notices.unshift([incomparable ? "checkDate" : "missingTime", "Some submission deadline readings omit a time or use different time zone information. Verify the exact closing time before relying on them."]);
  if (malformed) notices.unshift(["missingDate", "A submission deadline is incomplete or invalid. Verify the original notice before confirming it."]);
  if (deadlineConflict) {
    notices.unshift(["conflicting", "The sources give different submission deadlines. Confirm the operative deadline in the latest notice before filing."]);
  } else if (!valid.length && !malformed) {
    notices.unshift(["missingDate", "No submission deadline was extracted. Check the official listing and any corrigenda."]);
  }
  if (referenceMismatches.length) notices.unshift(["wrongNotice", "These documents list a different tender reference or ID from the original tender: " + referenceMismatches.join(", ") + ". Verify the document set before using its dates."]);
  return { items, notes: notices.map(([, text]) => text), notices: notices.map(([key]) => key),
    deadlines, deadlineConflict, deadlineNeedsReview, referenceMismatches,
    engine: modelRuns ? "Local LLM + text checks" : "Text checks", modelRuns, modelCoverage: { candidates: unknown.length, reviewed } };
}
