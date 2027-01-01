/** Escape a cell for CSV and neutralize spreadsheet formula prefixes. */
export function escapeCsvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (
    typeof value === "string" &&
    /^\s*[=+\-@]/.test(text)
  ) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}