import { parseCsv } from '@/lib/csv'

/** A row of `calendar_dates`: a key date shown on the calendar alongside events. */
export interface CalendarDate {
  id: string
  title: string
  description: string | null
  /** YYYY-MM-DD */
  start_date: string
  /** YYYY-MM-DD, null for a single day */
  end_date: string | null
  category: string
  url: string | null
  is_members_only: boolean
  /** Set when the row was added by a bulletin board notice. */
  bulletin_post_id?: string | null
}

export type CalendarDateInput = Omit<CalendarDate, 'id' | 'bulletin_post_id'>

/** Labels and colours match the legend in components/EventsCalendar.tsx. */
export const CALENDAR_CATEGORIES = [
  { value: 'exam', label: 'FRCS Exam', bg: '#FEF2F2', fg: '#DC2626' },
  { value: 'deadline', label: 'Deadline', bg: '#FFFBEB', fg: '#B45309' },
  { value: 'conference', label: 'Conference', bg: '#EFF6FF', fg: '#2563EB' },
  { value: 'external', label: 'External', bg: '#FAF5FF', fg: '#9333EA' },
]

const COLUMNS = ['title', 'start_date', 'end_date', 'category', 'description', 'url', 'is_members_only'] as const
type Column = (typeof COLUMNS)[number]
const REQUIRED: Column[] = ['title', 'start_date', 'category']

const MAX_ROWS = 1000
const EXAMPLE_PREFIX = 'example'

/** Starts with a BOM so Excel opens it as UTF-8. EXAMPLE rows are skipped on import. */
export const CALENDAR_CSV_TEMPLATE = '\uFEFF' + [
  COLUMNS.join(','),
  'EXAMPLE - FRCS Section 1,14/01/2027,,exam,Written papers,https://www.example.com,no',
  'EXAMPLE - Abstract submission closes,01/03/2027,,deadline,,,no',
  'EXAMPLE - Three-day conference,05/07/2027,07/07/2027,conference,"Commas are fine, inside quotes",https://www.example.com,no',
  'EXAMPLE - Members-only date,20/09/2027,,external,,,yes',
].join('\r\n') + '\r\n'

/** Accepts YYYY-MM-DD or day-first DD/MM/YYYY. Returns YYYY-MM-DD, or null if not a real date. */
export function parseCalendarDay(raw: string): string | null {
  const s = raw.trim()
  let y: number, m: number, d: number
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)
  if (match) {
    [y, m, d] = [+match[1], +match[2], +match[3]]
  } else {
    match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
    if (!match) return null
    ;[d, m, y] = [+match[1], +match[2], +match[3]]
  }
  // Date.UTC rolls 31 Feb into March, so check that nothing moved.
  const date = new Date(Date.UTC(y, m - 1, d))
  if (y < 2000 || y > 2100 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return date.toISOString().slice(0, 10)
}

/** Only http(s) links are allowed because these are rendered as an href. */
export function parseUrl(raw: string): string | null {
  const s = raw.trim()
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(s) ? s : `https://${s}`
  try {
    const url = new URL(withScheme)
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return null
    return withScheme
  } catch {
    return null
  }
}

export interface CalendarDateFields {
  title: string
  start_date: string
  end_date: string
  category: string
  description: string
  url: string
  is_members_only: boolean
}

/** Shared by the form and the CSV import, so both apply the same rules. */
export function validateCalendarDate(
  f: CalendarDateFields,
  /** A category to accept as-is: lets an existing row with an unlisted one still be edited. */
  existingCategory?: string
): { value: CalendarDateInput | null; errors: string[] } {
  const errors: string[] = []

  const title = f.title.trim()
  if (!title) errors.push('Title is required')

  const start = parseCalendarDay(f.start_date)
  if (!f.start_date.trim()) errors.push('Start date is required')
  else if (!start) errors.push(`Start date "${f.start_date.trim()}" is not a valid date (use DD/MM/YYYY)`)

  const end = f.end_date.trim() ? parseCalendarDay(f.end_date) : null
  if (f.end_date.trim() && !end) errors.push(`End date "${f.end_date.trim()}" is not a valid date (use DD/MM/YYYY)`)
  if (start && end && end < start) errors.push('End date is before the start date')

  const cat = f.category.trim()
  const category = existingCategory && cat === existingCategory
    ? cat
    : CALENDAR_CATEGORIES.find(
        (c) => c.value === cat.toLowerCase() || c.label.toLowerCase() === cat.toLowerCase()
      )?.value
  if (!cat) errors.push('Category is required')
  else if (!category) errors.push(`Category "${cat}" is not one of ${CALENDAR_CATEGORIES.map((c) => c.value).join(', ')}`)

  const url = f.url.trim() ? parseUrl(f.url) : null
  if (f.url.trim() && !url) errors.push(`Link "${f.url.trim()}" is not a valid web address`)

  if (errors.length > 0 || !start || !category) return { value: null, errors }
  return {
    value: {
      title,
      description: f.description.trim() || null,
      start_date: start,
      end_date: end,
      category,
      url,
      is_members_only: f.is_members_only,
    },
    errors,
  }
}

const TRUE_VALUES = ['yes', 'y', 'true', 't', '1']
const FALSE_VALUES = ['no', 'n', 'false', 'f', '0', '']

const duplicateKey = (d: { title: string; start_date: string }) =>
  `${d.start_date}|${d.title.trim().toLowerCase().replace(/\s+/g, ' ')}`

export interface CalendarCsvResult {
  /** Ready to insert. */
  valid: CalendarDateInput[]
  /** Row numbers as a spreadsheet shows them, with the header as row 1. */
  invalid: { row: number; title: string; errors: string[] }[]
  /** Already on the calendar, or repeated within the file. */
  duplicates: { row: number; title: string }[]
}

/** Throws with a user-facing message when the file as a whole is unusable. */
export function parseCalendarCsv(
  text: string,
  existing: { title: string; start_date: string }[]
): CalendarCsvResult {
  const clean = text.replace(/^\uFEFF/, '')
  // Some regional settings make Excel save "CSV" with semicolons or tabs.
  const firstLine = clean.split(/\r?\n/, 1)[0]
  const delimiter = firstLine.includes(',') ? ',' : firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ','
  const [header, ...rows] = parseCsv(clean, delimiter)
  if (!header) throw new Error('This file is empty.')

  const names = header.map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'))
  const missing = REQUIRED.filter((c) => !names.includes(c))
  if (missing.length > 0) {
    throw new Error(`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. The first row must contain the template's column headings.`)
  }
  if (rows.length > MAX_ROWS) throw new Error(`This file has ${rows.length} rows. The limit is ${MAX_ROWS} per upload.`)

  const result: CalendarCsvResult = { valid: [], invalid: [], duplicates: [] }
  const seen = new Set(existing.map(duplicateKey))

  rows.forEach((cells, i) => {
    if (cells.every((c) => c.trim() === '')) return
    const get = (c: Column) => cells[names.indexOf(c)] ?? ''
    const title = get('title').trim()
    if (title.toLowerCase().startsWith(EXAMPLE_PREFIX)) return

    const row = i + 2
    const members = get('is_members_only').trim().toLowerCase()
    const { value, errors } = validateCalendarDate({
      title,
      start_date: get('start_date'),
      end_date: get('end_date'),
      category: get('category'),
      description: get('description'),
      url: get('url'),
      is_members_only: TRUE_VALUES.includes(members),
    })
    if (!TRUE_VALUES.includes(members) && !FALSE_VALUES.includes(members)) {
      errors.push(`Members only "${members}" should be yes or no`)
    }
    if (!value || errors.length > 0) {
      result.invalid.push({ row, title, errors })
      return
    }
    const key = duplicateKey(value)
    if (seen.has(key)) {
      result.duplicates.push({ row, title })
      return
    }
    seen.add(key)
    result.valid.push(value)
  })

  return result
}
