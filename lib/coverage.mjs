export function documentCoverage(documents) {
  return documents.map(({ name, pages }, file) => {
    const unreadable = [];
    for (const [index, page] of pages.entries()) {
      if (!page.trim()) unreadable.push(index + 1);
    }
    return { file, name, pages: pages.length, readable: pages.length - unreadable.length, unreadable };
  });
}

const label = /^[\p{L}][\p{L}\d /&().-]{1,64}:$/u;
const heading = /^(?:[\p{L}][\p{L}\d /&().-]{1,64}:|[\p{Lu}][\p{Lu}\d /&().-]{2,64}$)/u;
const newItem = /^(?:[•*–-]\s+|\((?:\d+|[A-Za-z]+)\)\s+|(?:\d+(?:\.\d+)*|[A-Za-z]|[IVXLCDMivxlcdm]{2,6})[.)]\s+|\d+(?:\.\d+)+\s+\p{Lu})/u;
const listContinuation = /^\p{Ll}[^:]*\b(?:as (?:follows|under)|(?:listed|specified|shown) below)\s*:\s*[-–—]?$/u;

export function clauseSpan(lines, start) {
  const first = lines[start].trim();
  const following = lines[start + 1]?.trim();
  const result = { excerpt: first, lineEnd: start + 1 };
  if (!first || !following || newItem.test(following)) return result;

  const amount = /^(?:INR\b|Rs\.?\s|\p{Sc})/iu.test(following);
  const continuesSentence = !/[.!?;:)]$/.test(first) && (/^\p{Ll}/u.test(following) || amount || first.endsWith("&"));
  if (!amount && heading.test(following) && !(continuesSentence && listContinuation.test(following))) return result;
  if (label.test(first) || continuesSentence) {
    return { excerpt: first + "\n" + following, lineEnd: start + 2 };
  }
  return result;
}
