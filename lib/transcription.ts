export function replaceTranscriptionLine(document: string, sourceLine: string, correction: string): string {
  const replacement = correction.trim();
  if (!replacement || replacement.length > 600 || /[\r\n]/.test(replacement)) {
    throw new Error("Enter one corrected source line of up to 600 characters.");
  }
  const lines = document.split(/\r?\n/);
  const matches = lines.flatMap((line, index) => line.trim() === sourceLine ? [index] : []);
  if (matches.length !== 1) throw new Error("Open the full document to correct this source line.");
  lines[matches[0]] = replacement;
  return lines.join("\n");
}
