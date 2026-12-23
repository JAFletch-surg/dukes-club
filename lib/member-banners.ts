import { londonToday } from '@/lib/bulletin'
import { parseCalendarDay, parseUrl } from '@/lib/calendar-dates'

/** A row of `member_banners`. See supabase/create-member-banners.sql. */
export interface MemberBanner {
  id: string
  category: string
  title: string
  message: string | null
  /** A web address, or a path on this site such as /members/videos. */
  link_url: string | null
  link_label: string | null
  is_active: boolean
  /** YYYY-MM-DD, inclusive, UK time */
  starts_on: string
  /** YYYY-MM-DD, inclusive. Null means until switched off. */
  ends_on: string | null
}

export type MemberBannerInput = Omit<MemberBanner, 'id'>

/** What the strip needs to draw itself. */
export type BannerContent = Pick<MemberBanner, 'category' | 'title' | 'message' | 'link_url' | 'link_label'>

export const BANNER_CATEGORIES = [
  { value: 'feature', label: 'New feature' },
  { value: 'news', label: 'News' },
  { value: 'course', label: 'Course' },
  { value: 'event', label: 'Event' },
  { value: 'notice', label: 'Notice' },
]

/** Match the CHECK constraints on the table. */
export const BANNER_LIMITS = { title: 80, message: 160, link_label: 30 }

export const DEFAULT_LINK_LABEL = 'Find out more'

/** Ids of the live banners this browser has closed, joined with dots. */
export const DISMISSED_COOKIE = 'dc_dismissed_banners'

export const isSitePath = (url: string) => /^\/(?![/\\])/.test(url)

export type BannerState = 'live' | 'scheduled' | 'ended' | 'off'

export function bannerState(
  b: Pick<MemberBanner, 'is_active' | 'starts_on' | 'ends_on'>,
  today = londonToday()
): BannerState {
  if (b.ends_on && b.ends_on < today) return 'ended'
  if (!b.is_active) return 'off'
  return b.starts_on > today ? 'scheduled' : 'live'
}

export interface MemberBannerFields {
  category: string
  title: string
  message: string
  link_url: string
  link_label: string
  is_active: boolean
  starts_on: string
  ends_on: string
}

export function validateBanner(f: MemberBannerFields): { value: MemberBannerInput | null; errors: string[] } {
  const errors: string[] = []

  const title = f.title.trim()
  if (!title) errors.push('Headline is required')

  const link = f.link_url.trim()
  const link_url = !link ? null : isSitePath(link) ? link : parseUrl(link)
  if (link && !link_url) errors.push('The link must be a web address, or a page on this site such as /members/videos')

  const starts_on = parseCalendarDay(f.starts_on)
  if (!starts_on) errors.push('Choose a first day')
  const ends_on = f.ends_on ? parseCalendarDay(f.ends_on) : null
  if (f.ends_on && !ends_on) errors.push('The last day is not a valid date')
  if (starts_on && ends_on && ends_on < starts_on) errors.push('The last day is before the first day')

  if (errors.length > 0 || !starts_on) return { value: null, errors }
  return {
    value: {
      category: f.category,
      title,
      message: f.message.trim() || null,
      link_url,
      link_label: (link_url && f.link_label.trim()) || null,
      is_active: f.is_active,
      starts_on,
      ends_on,
    },
    errors,
  }
}
