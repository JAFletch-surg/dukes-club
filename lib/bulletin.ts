import { parseUrl } from '@/lib/calendar-dates'
import { htmlToPlainText, richTextToHtml } from '@/lib/rich-text'

export type BulletinCategory = 'event' | 'survey' | 'research' | 'job'
export type BulletinStatus = 'draft' | 'published' | 'archived'

/** A row of `bulletin_posts`. See supabase/create-bulletin-board.sql. */
export interface BulletinPost {
  id: string
  title: string
  slug: string
  category: BulletinCategory
  summary: string | null
  body_html: string | null
  body_plain: string | null
  image_url: string | null
  organisation: string | null
  location: string | null
  link_url: string | null
  contact_name: string | null
  contact_email: string | null
  /** Dates are YYYY-MM-DD. */
  starts_on: string | null
  ends_on: string | null
  closes_on: string | null
  details: Record<string, string>
  status: BulletinStatus
  is_pinned: boolean
  show_on_calendar: boolean
  published_at: string | null
  /** Last day the notice is on the board. Set by a database trigger. */
  expires_on: string
  created_at: string
}

/** Columns the board needs: everything except the full description. */
export const BULLETIN_CARD_COLUMNS =
  'id, title, slug, category, summary, image_url, organisation, location, starts_on, ends_on, closes_on, details, is_pinned, published_at, expires_on'

export type BulletinCard = Pick<BulletinPost,
  'id' | 'title' | 'slug' | 'category' | 'summary' | 'image_url' | 'organisation' | 'location' |
  'starts_on' | 'ends_on' | 'closes_on' | 'details' | 'is_pinned' | 'published_at' | 'expires_on'>

interface CategoryConfig {
  label: string
  plural: string
  /** The main button on the notice. */
  action: string
  organisationLabel: string
  hasLocation: boolean
  closesLabel: string
  /** Free-text extras stored in `details`. */
  details: { key: string; label: string; placeholder: string }[]
  /** Guidance shown to admins. */
  hint: string
  /** Paper, and the darker ink that goes on it. */
  paper: string
  ink: string
  pin: string
}

export const BULLETIN_CATEGORIES: Record<BulletinCategory, CategoryConfig> = {
  event: {
    label: 'Event / Course',
    plural: 'Events & Courses',
    action: 'Find out more',
    organisationLabel: 'Organiser',
    hasLocation: true,
    closesLabel: 'Booking deadline',
    details: [{ key: 'cost', label: 'Cost', placeholder: 'e.g. £250, or Free' }],
    hint: 'External events and courses, including paid ones. Dukes’ Club events belong in Events.',
    paper: '#FFF6C9', ink: '#7A5200', pin: '#D92D20',
  },
  survey: {
    label: 'Survey',
    plural: 'Surveys',
    action: 'Take the survey',
    organisationLabel: 'Run by',
    hasLocation: false,
    closesLabel: 'Closing date',
    details: [
      { key: 'time', label: 'Time to complete', placeholder: 'e.g. 5 minutes' },
      { key: 'audience', label: 'Who it’s for', placeholder: 'e.g. ST3 and above' },
    ],
    hint: 'Surveys members are invited to complete.',
    paper: '#DDF0FF', ink: '#0B4F85', pin: '#E5A718',
  },
  research: {
    label: 'Research',
    plural: 'Research',
    action: 'Get involved',
    organisationLabel: 'Institution',
    hasLocation: false,
    closesLabel: 'Closing date',
    details: [
      { key: 'lead', label: 'Lead', placeholder: 'e.g. Miss A Surgeon' },
      { key: 'needed', label: 'What’s needed', placeholder: 'e.g. Site leads and data collectors' },
      { key: 'ethics', label: 'Ethics approval', placeholder: 'e.g. Approved, or Not required' },
    ],
    hint: 'Studies and collaboratives looking for collaborators.',
    paper: '#DFF5E1', ink: '#14572A', pin: '#2563EB',
  },
  job: {
    label: 'Job',
    plural: 'Jobs',
    action: 'View and apply',
    organisationLabel: 'Employer',
    hasLocation: true,
    closesLabel: 'Closing date',
    details: [
      { key: 'grade', label: 'Grade', placeholder: 'e.g. Research fellow' },
      { key: 'duration', label: 'Length', placeholder: 'e.g. 12 months, fixed term' },
      { key: 'salary', label: 'Salary', placeholder: 'e.g. £55,000 to £63,000' },
    ],
    hint: 'Posts such as research fellowships, direct from the employer. No recruitment agency adverts.',
    paper: '#FFE3DC', ink: '#8A2B14', pin: '#15803D',
  },
}

export const BULLETIN_CATEGORY_KEYS = Object.keys(BULLETIN_CATEGORIES) as BulletinCategory[]

/** Today in UK time as YYYY-MM-DD, matching the database's expiry rule. */
export function londonToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}

export function formatDay(day: string, withYear = true): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' as const } : {}),
  })
}

export function formatDayRange(start: string, end: string | null): string {
  if (!end || end === start) return formatDay(start)
  return `${formatDay(start, start.slice(0, 4) !== end.slice(0, 4))} – ${formatDay(end)}`
}

/** The one date that matters on a card: when it happens, or when it closes. */
export function bulletinWhen(p: Pick<BulletinPost, 'category' | 'starts_on' | 'ends_on' | 'closes_on'>): string | null {
  if (p.category === 'event') return p.starts_on ? formatDayRange(p.starts_on, p.ends_on) : null
  return p.closes_on ? `Closes ${formatDay(p.closes_on)}` : null
}

/** Date to act by, used for "closing soon" ordering. Null when open-ended. */
export function bulletinDeadline(p: Pick<BulletinPost, 'category' | 'starts_on' | 'closes_on'>, today: string): string | null {
  if (p.closes_on && p.closes_on >= today) return p.closes_on
  return p.category === 'event' ? p.starts_on : null
}

/* ── Admin form ── */

export interface BulletinForm {
  title: string
  category: BulletinCategory
  summary: string
  body: string
  image_url: string
  organisation: string
  location: string
  link_url: string
  contact_name: string
  contact_email: string
  starts_on: string
  ends_on: string
  closes_on: string
  details: Record<string, string>
  is_pinned: boolean
  show_on_calendar: boolean
}

export const EMPTY_BULLETIN_FORM: BulletinForm = {
  title: '', category: 'event', summary: '', body: '', image_url: '', organisation: '', location: '',
  link_url: '', contact_name: '', contact_email: '', starts_on: '', ends_on: '', closes_on: '',
  details: {}, is_pinned: false, show_on_calendar: false,
}

/** Drafts may be incomplete; the rest is only required to publish. */
export function buildBulletinPayload(
  form: BulletinForm,
  status: BulletinStatus,
  today = londonToday()
): { payload: Partial<BulletinPost> | null; errors: string[] } {
  const config = BULLETIN_CATEGORIES[form.category]
  const isEvent = form.category === 'event'
  const errors: string[] = []
  const text = (v: string) => v.trim() || null

  const bodyHtml = richTextToHtml(form.body)
  const bodyPlain = htmlToPlainText(bodyHtml)
  const link = form.link_url.trim() ? parseUrl(form.link_url) : null
  const email = text(form.contact_email)

  if (!form.title.trim()) errors.push('Title is required')
  if (isEvent && !form.starts_on) errors.push('Start date is required')
  if (isEvent && form.ends_on && form.ends_on < form.starts_on) errors.push('End date is before the start date')
  if (form.link_url.trim() && !link) errors.push('The web link is not a valid web address')
  if (email && !/^[^\s@<>"?&]+@[^\s@<>"?&]+\.[^\s@<>"?&]+$/.test(email)) errors.push('The contact email is not a valid email address')

  if (status === 'published') {
    if (!bodyPlain && !form.summary.trim()) errors.push('Add a description or a card summary')
    if (!link && !email) errors.push('Add a web link or a contact email so members can respond')
    if (isEvent && form.starts_on && (form.ends_on || form.starts_on) < today) errors.push('This event has already finished')
    if (!isEvent && form.closes_on && form.closes_on < today) errors.push('The closing date has already passed')
  }
  if (errors.length > 0) return { payload: null, errors }

  const details: Record<string, string> = {}
  for (const { key } of config.details) {
    const value = form.details[key]?.trim()
    if (value) details[key] = value
  }

  return {
    errors,
    payload: {
      title: form.title.trim(),
      category: form.category,
      summary: text(form.summary) || (bodyPlain ? shorten(bodyPlain) : null),
      body_html: bodyHtml || null,
      body_plain: bodyPlain || null,
      image_url: text(form.image_url),
      organisation: text(form.organisation),
      location: config.hasLocation ? text(form.location) : null,
      link_url: link,
      contact_name: text(form.contact_name),
      contact_email: email,
      starts_on: isEvent ? form.starts_on : null,
      ends_on: isEvent ? form.ends_on || null : null,
      closes_on: form.closes_on || null,
      details,
      is_pinned: form.is_pinned,
      show_on_calendar: isEvent && form.show_on_calendar,
      status,
    },
  }
}

/** Opening of the description, cut at a word boundary. */
function shorten(value: string, max = 180): string {
  const flat = value.replace(/\s+/g, ' ').trim()
  return flat.length <= max ? flat : `${flat.slice(0, max).replace(/\s+\S*$/, '')}…`
}

export function uniqueSlug(title: string, taken: string[]): string {
  const base = title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’']/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'notice'
  let slug = base
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${n}`
  return slug
}
