// Custom round-up items and the running order of the email.
//
// Shared by the admin panel and the sender, so what the panel calls "live" is
// exactly what goes out. See supabase/add-digest-custom-items.sql.

import { londonToday } from '@/lib/bulletin'
import { parseCalendarDay } from '@/lib/calendar-dates'
import { docLines, type DocNode } from '@/lib/learning'
import { bodyProblems, hasBody } from './digest-body'

/** The built-in sections, in their original order. */
export const DIGEST_SECTIONS = ['events', 'posts', 'bulletin', 'videos'] as const
export type DigestSectionKey = (typeof DIGEST_SECTIONS)[number]

export const isDigestSection = (key: string): key is DigestSectionKey =>
  (DIGEST_SECTIONS as readonly string[]).includes(key)

/** A row of `digest_custom_items`. */
export interface DigestCustomItem {
  id: string
  title: string
  body: DocNode | null
  /** False: each member gets it once. True: in every round-up until its last day. */
  repeats: boolean
  /** YYYY-MM-DD, inclusive, UK time. */
  starts_on: string
  ends_on: string | null
  status: 'draft' | 'published'
  /** When it was last switched from draft to published. Set by a trigger. */
  published_at: string | null
}

export const CUSTOM_ITEM_COLUMNS = 'id, title, body, repeats, starts_on, ends_on, status, published_at'

export const CUSTOM_TITLE_MAX = 150

/** Long enough for a monthly reader's next round-up to come round, plus a week
 *  for members held over by the daily limit. */
export const FULL_RUN_DAYS = 35

export type CustomItemState = 'draft' | 'scheduled' | 'live' | 'ended'

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * The last day an item can go out. Without one set, a once-only item finishes
 * by itself when every member has had a turn, so it doesn't sit in the running
 * order for ever; a repeating one carries on until it is taken down.
 */
export function customItemLastDay(item: Pick<DigestCustomItem, 'repeats' | 'starts_on' | 'ends_on' | 'published_at'>): string | null {
  if (item.ends_on) return item.ends_on
  if (item.repeats) return null
  const published = item.published_at ? londonToday(new Date(item.published_at)) : item.starts_on
  return addDays(published > item.starts_on ? published : item.starts_on, FULL_RUN_DAYS)
}

export function customItemState(item: Omit<DigestCustomItem, 'id' | 'title' | 'body'>, now = new Date()): CustomItemState {
  if (item.status === 'draft') return 'draft'
  const today = londonToday(now)
  const last = customItemLastDay(item)
  if (last && last < today) return 'ended'
  return item.starts_on > today ? 'scheduled' : 'live'
}

/**
 * Whether a live item belongs in the next email to a member who last heard
 * from us at `since`. A once-only item is new to them if, back then, it either
 * wasn't published or hadn't reached its first day.
 */
export function isCustomItemDue(item: DigestCustomItem, since: Date): boolean {
  if (item.repeats) return true
  return (!!item.published_at && since < new Date(item.published_at)) || londonToday(since) < item.starts_on
}

/**
 * Turn the saved running order into a complete one: every built-in section and
 * every given custom item, each exactly once. A new item starts at the top, as
 * the thing somebody has just written; a section missing from the saved list
 * goes to the end.
 */
export function resolveLayout(saved: string[], customIds: string[]): string[] {
  const kept = [...new Set(saved)].filter((key) => isDigestSection(key) || customIds.includes(key))
  return [
    ...customIds.filter((id) => !kept.includes(id)),
    ...kept,
    ...DIGEST_SECTIONS.filter((key) => !kept.includes(key)),
  ]
}

/* ── Admin form ── */

export interface CustomItemForm {
  title: string
  body: DocNode | null
  repeats: boolean
  starts_on: string
  ends_on: string
}

/** Drafts may be incomplete; the rest is only required to publish. */
export function buildCustomItem(
  form: CustomItemForm,
  status: DigestCustomItem['status'],
  /** When it was published, if it already has been. */
  publishedAt: string | null = null,
  now = new Date()
): { value: Omit<DigestCustomItem, 'id' | 'published_at'> | null; errors: string[] } {
  const errors: string[] = []

  const title = form.title.trim()
  if (!title) errors.push('Add a heading')

  const starts_on = parseCalendarDay(form.starts_on)
  if (!starts_on) errors.push('Choose a first day')
  const ends_on = form.ends_on ? parseCalendarDay(form.ends_on) : null
  if (form.ends_on && !ends_on) errors.push('The last day is not a valid date')
  if (starts_on && ends_on && ends_on < starts_on) errors.push('The last day is before the first day')

  if (status === 'published') {
    if (!hasBody(form.body)) errors.push('Write something, or add a picture, before publishing')
    errors.push(...bodyProblems(form.body))
    if (starts_on && errors.length === 0) {
      const last = customItemLastDay({
        repeats: form.repeats, starts_on, ends_on, published_at: publishedAt ?? now.toISOString(),
      })
      if (last && last < londonToday(now)) errors.push('These dates have passed. Choose a new first day to send it again')
    }
  }

  if (errors.length > 0 || !starts_on) return { value: null, errors }
  return { value: { title, body: form.body, repeats: form.repeats, starts_on, ends_on, status }, errors }
}

/** The opening words, for the inbox preview line. */
export function customItemSummary(item: DigestCustomItem, max = 140): string {
  const text = docLines(item.body).join(' ').replace(/\s+/g, ' ')
  return text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`
}
