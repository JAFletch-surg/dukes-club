import Link from 'next/link'
import { ArrowRight, Building2, Calendar, Clock, MapPin } from 'lucide-react'
import { BULLETIN_CATEGORIES, bulletinWhen, formatDay, type BulletinCard, type BulletinCategory } from '@/lib/bulletin'

const TILTS = ['-1.4deg', '0.9deg', '-0.5deg', '1.5deg', '-1deg', '0.4deg']

export function paperStyle(category: BulletinCategory, index?: number) {
  const { paper, ink, pin } = BULLETIN_CATEGORIES[category]
  return {
    '--paper': paper,
    '--ink': ink,
    '--pin': pin,
    ...(index === undefined ? {} : { '--tilt': TILTS[index % TILTS.length] }),
  } as React.CSSProperties
}

/** One notice pinned to the board. `compact` is the smaller dashboard version. */
export function NoticeCard({ post, index, today, compact = false }: {
  post: BulletinCard
  index: number
  today: string
  compact?: boolean
}) {
  const config = BULLETIN_CATEGORIES[post.category]
  const when = bulletinWhen(post)
  const WhenIcon = post.category === 'event' ? Calendar : Clock
  const bookBy = post.category === 'event' && post.closes_on && post.closes_on >= today ? post.closes_on : null

  return (
    <Link
      href={`/members/bulletin/${post.slug}`}
      style={paperStyle(post.category, index)}
      className="bb-paper bb-notice group block p-4 pt-6 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink)]">{config.label}</span>
        {post.is_pinned && (
          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 text-white bg-[var(--ink)]">Featured</span>
        )}
      </div>
      {!compact && post.image_url && (
        <img src={post.image_url} alt="" loading="lazy" className="w-full h-36 object-cover mb-3 border-4 border-white shadow-sm" />
      )}
      <h3 className={`font-bold leading-snug text-navy break-words ${compact ? 'text-sm line-clamp-2' : 'text-lg'}`}>{post.title}</h3>
      {!compact && post.summary && <p className="text-sm leading-relaxed mt-2 line-clamp-4">{post.summary}</p>}
      <ul className={`space-y-1 mt-3 ${compact ? 'text-xs' : 'text-[13px]'}`}>
        {when && <li className="flex gap-2 font-semibold text-[var(--ink)]"><WhenIcon size={14} className="shrink-0 mt-0.5" /> {when}</li>}
        {!compact && post.organisation && <li className="flex gap-2"><Building2 size={14} className="shrink-0 mt-0.5" /> {post.organisation}</li>}
        {!compact && post.location && <li className="flex gap-2"><MapPin size={14} className="shrink-0 mt-0.5" /> {post.location}</li>}
        {!compact && bookBy && <li className="flex gap-2"><Clock size={14} className="shrink-0 mt-0.5" /> Book by {formatDay(bookBy)}</li>}
      </ul>
      {!compact && (
        <p className="flex items-center justify-between mt-4 pt-2.5 border-t border-dashed border-black/20 text-xs">
          <span className="text-black/60">{post.published_at && `Pinned ${formatDay(post.published_at.slice(0, 10))}`}</span>
          <span className="inline-flex items-center gap-1 font-bold text-navy group-hover:underline">Read notice <ArrowRight size={13} /></span>
        </p>
      )}
    </Link>
  )
}
