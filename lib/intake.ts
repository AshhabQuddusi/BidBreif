export function scanSensitive(text: string): boolean {
  // Exclude ISO dates from the phone scan. Real-looking US SSNs and telephone numbers block intake.
  const withoutDates = text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, "");
  return /\b\d{3}-\d{2}-\d{4}\b/.test(text) ||
    /(?:^|[^\d])(?:\+?1[-. ]?)?(?:\(\d{3}\)|\d{3})[-. ]?\d{3}[-. ]?\d{4}(?!\d)/.test(withoutDates) ||
    /(?:^|\D)\+91[ -]?[6-9]\d{4}[ -]?\d{5}(?!\d)/.test(withoutDates);
}

export function checkDocuments(denial: string, claim: string): void {
  if (!denial.trim() || !claim.trim()) throw new Error("Add both the denial notice and the matching claim form.");
  if (denial.length > 18000 || claim.length > 18000) throw new Error("Keep each document under 18,000 characters.");
  if (scanSensitive(denial + "\n" + claim)) throw new Error("A phone or Social Security number was detected. Replace the identifying details with synthetic values and retry.");
}
