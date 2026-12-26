import Link from 'next/link'
import { Star } from 'lucide-react'
import {
  LEARNING_FORMATS, LEARNING_TOPICS, formatDate, resourceFormats, resourceHref, tagHref, topicStyle, type LearningCard,
} from '@/lib/learning'

/** The coloured divider tab that marks a topic. */
export function TopicTab({ topic }: { topic: LearningCard['topic'] }) {
  const { icon: Icon, label } = LEARNING_TOPICS[topic]
  return <span className="lr-tab"><Icon size={13} /> {label}</span>
}

/** Search snippets mark matches as [[word]]. */
function Snippet({ text }: { text: string }) {
  return <>{text.replace(/\s+/g, ' ').split(/\[\[(.*?)\]\]/).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>
}

export function ResourceCard({ resource, snippet, onTag }: {
  resource: LearningCard
  snippet?: string | null
  /** On the browse page, filter in place. Elsewhere a tag is a link. */
  onTag?: (tag: string) => void
}) {
  const formats = resourceFormats(resource)
  return (
    <article style={topicStyle(resource.topic)} className="lr-card group">
      <TopicTab topic={resource.topic} />
      <div className="lr-card-face">
        <h3 className="text-[17px] font-bold leading-snug text-navy break-words">
          {/* The whole card is the link; the tag buttons sit above it. */}
          <Link href={resourceHref(resource)} className="after:absolute after:inset-0 group-hover:underline decoration-2 underline-offset-2 outline-none">{resource.title}</Link>
          {resource.is_featured && <Star size={15} aria-label="Featured" className="inline ml-1.5 -mt-1 fill-gold text-gold" />}
        </h3>
        {(snippet || resource.summary) && (
          <p className="lr-snippet text-sm leading-relaxed mt-1.5 line-clamp-3">{snippet ? <>…<Snippet text={snippet} />…</> : resource.summary}</p>
        )}
        {resource.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 mt-3">
            {resource.tags.map((t) => (
              <li key={t}>
                {onTag
                  ? <button type="button" onClick={() => onTag(t)} className="lr-tag relative">{t}</button>
                  : <Link href={tagHref(t)} className="lr-tag relative inline-block">{t}</Link>}
              </li>
            ))}
          </ul>
        )}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-auto pt-3.5 text-xs text-foreground/70">
          {formats.map((f) => {
            const { icon: Icon, label } = LEARNING_FORMATS[f]
            return <span key={f} className="inline-flex items-center gap-1 font-semibold text-[var(--lr-ink)]"><Icon size={13} /> {label}</span>
          })}
          <span>{[resource.author?.full_name, formatDate(resource.edited_at ?? resource.published_at)].filter(Boolean).join(', ')}</span>
        </p>
      </div>
    </article>
  )
}
