/**
 * RFC4180-style CSV state machine: handles quoted fields containing commas or
 * newlines, escaped "" inside quoted fields, and CRLF/LF line endings.
 * Trims trailing blank lines and pads ragged rows to a rectangular grid.
 */
export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let i = 0
  const n = text.length

  while (i < n) {
    const char = text[i]
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue }
        inQuotes = false; i++; continue
      }
      field += char; i++; continue
    } else {
      if (char === '"') { inQuotes = true; i++; continue }
      if (char === delimiter) { row.push(field); field = ''; i++; continue }
      if (char === '\r') { i++; continue }
      if (char === '\n') { row.push(field); field = ''; rows.push(row); row = []; i++; continue }
      field += char; i++; continue
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row) }

  while (rows.length > 0 && rows[rows.length - 1].every(c => c.trim() === '')) rows.pop()

  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0)
  return rows.map(r => r.length < maxCols ? [...r, ...Array(maxCols - r.length).fill('')] : r)
}

/**
 * Read a CSV as text. Excel's plain "CSV" format is saved as Windows-1252
 * rather than UTF-8, which would otherwise turn £, – and accents into "\uFFFD".
 */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}
