import Link from 'next/link'
import { LayoutGrid } from 'lucide-react'
import { LEARNING_TOPICS, LEARNING_TOPIC_KEYS, topicStyle, type LearningTopic } from '@/lib/learning'

/** Not a click that should open a new tab or window. */
export const isPlainClick = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

export const topicHref = (topic: LearningTopic) => `/members/learning?topic=${topic}`

/** The row of topic tabs that stays at the top of every learning page. */
export function TopicNav({ active, onSelect }: {
  active?: LearningTopic | null
  /** On the browse page itself, switch topic without a page load. */
  onSelect?: (topic: LearningTopic | null) => void
}) {
  return (
    <nav aria-label="Topics" className="lr-topicnav">
      <Link href="/members/learning" className="lr-all" aria-label="All topics" title="All topics" onClick={onSelect && ((e) => { if (isPlainClick(e)) { e.preventDefault(); onSelect(null) } })}><LayoutGrid size={15} /></Link>
      {LEARNING_TOPIC_KEYS.map((key) => {
        const { icon: Icon, label } = LEARNING_TOPICS[key]
        return (
          <Link key={key} href={topicHref(key)} style={topicStyle(key)} aria-current={active === key ? 'page' : undefined}
            onClick={onSelect && ((e) => { if (isPlainClick(e)) { e.preventDefault(); onSelect(key) } })}
            // On a phone the row scrolls sideways, so bring the current topic into view.
            ref={active === key ? (el) => { el?.parentElement?.scrollTo({ left: el.offsetLeft - 16 }) } : undefined}>
            <Icon size={15} /> {label}
          </Link>
        )
      })}
    </nav>
  )
}
