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

const rules = [
  ["deadline", /^(?:revised )?(?:bid )?(?:submission deadline|submission end date|closing date|last date(?: for submission)?|due date)\s*:/i],
  ["registration", /^(?:GST|PAN|registration)(?:\b|\/).*:/i],
  ["experience", /^(?:prior |work )?experience\s*:/i],
  ["turnover", /^(?:annual )?turnover\s*:/i],
  ["security", /^(?:EMD|bid security|bid securing declaration)\s*:/i],
  ["authority", /^(?:OEM authori[sz]ation|signing authority|letter of authori[sz]ation)\s*:/i],
  ["declaration", /^(?:declaration|non-blacklisting)\s*:/i],
  ["format", /\b(?:separate covers|two-cover system)\b/i],
];

export function locateLines(documents) {
  const lines = [];
  for (const [file, document] of documents.entries()) {
    for (const [page, text] of document.pages.entries()) {
      for (const [lineNumber, line] of text.split(/\r?\n/).entries()) {
        const excerpt = line.trim();
        if (!excerpt || excerpt.length > 1400 || instruction.test(excerpt)) continue;
        lines.push({ id: lines.length + 1, file, document: document.name, page: page + 1, line: lineNumber + 1, excerpt });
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
        (item.kind !== "deadline" || deadlineKey(valid.get(item.id).excerpt))) {
      result.set(item.id, item.kind);
    }
  }
  return result;
}

function deadlineKey(excerpt) {
  const date = excerpt.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[-/ ](?:\d{1,2}|[A-Za-z]{3,9})[-/ ]\d{4})\b/);
  if (!date) return null;
  const time = excerpt.slice(date.index + date[0].length).match(/\b(\d{1,2}):([0-5]\d)\s*(am|pm)?/i);
  const [first, middle, last] = date[0].toLowerCase().split(/[-/ ]/);
  const months = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
  const month = Number(middle) || months.indexOf(middle.slice(0, 3)) + 1;
  const [year, day] = first.length === 4 ? [first, last] : [last, first];
  let dateKey = [year, month || middle, Number(day)].join("-");
  if (time) {
    const period = time[3]?.toLowerCase();
    const hour = period ? Number(time[1]) % 12 + (period === "pm" ? 12 : 0) : Number(time[1]);
    dateKey += "/" + hour + ":" + time[2];
  }
  return dateKey;
}

export async function analyzeTender(documents, classify) {
  const lines = locateLines(documents);
  const known = new Map();
  for (const line of lines) {
    const rule = rules.find(([, expression]) => expression.test(line.excerpt));
    if (rule) known.set(line.id, rule[0]);
  }
  const unknown = lines.filter(line => !known.has(line.id) && candidate.test(line.excerpt) && !issuerAction.test(line.excerpt));
  const review = new Map();
  const notes = [];
  let modelRuns = 0;
  if (classify && unknown.length) {
    for (let index = 0; index < Math.min(unknown.length, 48); index += 12) {
      const batch = unknown.slice(index, index + 12);
      try {
        const suggestions = await classify(batch);
        for (const [id, kind] of acceptReferences(suggestions, batch)) review.set(id, kind);
        modelRuns++;
      } catch {
        notes.push("Model review was interrupted. The checklist includes explicit fields and any completed model results. Check the remaining clauses manually.");
        break;
      }
    }
    if (unknown.length > 48) notes.push("Model review was limited to 48 candidate clauses. Inspect the remaining tender text.");
  } else if (!classify) notes.push("Only explicitly labelled items were checked. Review the rest of the tender manually.");

  const items = lines.flatMap(line => {
    const kind = known.get(line.id) ?? review.get(line.id);
    return kind ? [{ ...line, kind, origin: known.has(line.id) ? "Text match" : "Model suggestion" }] : [];
  });
  const deadlines = items.filter(item => item.kind === "deadline").map(item => deadlineKey(item.excerpt)).filter(Boolean);
  const deadlineConflict = new Set(deadlines).size > 1;
  if (deadlineConflict) {
    notes.unshift("The sources give different submission deadlines. Confirm the operative deadline in the latest notice before filing.");
  } else if (!deadlines.length) {
    notes.unshift("No submission deadline was extracted. Check the official listing and any corrigenda.");
  }
  return { items, notes, deadlineConflict, engine: modelRuns ? "Local LLM + text checks" : "Text checks", modelRuns };
}
