'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { FolderOpen, Loader, PenLine, Plus, Search, X } from 'lucide-react'
import { ResourceCard } from '@/components/learning/resource-card'
import { TopicNav, isPlainClick, topicHref } from '@/components/learning/topic-nav'
import {
  LEARNING_FORMATS, LEARNING_TOPICS, LEARNING_TOPIC_KEYS, isLearningTopic, resourceFormats, topicStyle,
  type LearningCard, type LearningFormat, type LearningTopic,
} from '@/lib/learning'
import { countTags, loadPublishedCards, searchLearning } from '@/lib/learning-data'

const PAGE_SIZE = 18

const plural = (n: number) => `${n} ${n === 1 ? 'resource' : 'resources'}`

export default function LearningPage() {
  // useSearchParams needs a Suspense boundary for the static build.
  return <Suspense><LearningLibrary /></Suspense>
}

function LearningLibrary() {
  const params = useSearchParams()
  const topicParam = params.get('topic')
  const topic = isLearningTopic(topicParam) ? topicParam : null
  const tag = params.get('tag')
  const query = params.get('q')?.trim() ?? ''

  const [cards, setCards] = useState<LearningCard[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [text, setText] = useState(query)
  const [hits, setHits] = useState<{ query: string; rows: { id: string; snippet: string | null }[]; failed: boolean } | null>(null)
  const [format, setFormat] = useState<LearningFormat | 'all'>('all')
  const [sort, setSort] = useState<'newest' | 'title'>('newest')
  const [shown, setShown] = useState(PAGE_SIZE)
  const topRef = useRef<HTMLDivElement>(null)
  const typed = useRef(query)

  useEffect(() => {
    loadPublishedCards()
      .then((data) => { setCards(data); setStatus('ready') })
      .catch((err) => { console.error('[Learning] load failed:', err); setStatus('error') })
  }, [])

  /** Topic, tag and search live in the address, so Back and shared links work. */
  const go = useCallback((changes: Record<string, string | null>, { replace = false } = {}) => {
    const next = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(changes)) { if (value) next.set(key, value); else next.delete(key) }
    const url = `/members/learning${next.size ? `?${next}` : ''}`
    if (replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
    setShown(PAGE_SIZE)
    if (!replace) topRef.current?.scrollIntoView({ block: 'start' })
  }, [])

  // Typing updates the address after a pause; Back updates the box.
  useEffect(() => {
    if (text.trim() === query) return
    const timer = setTimeout(() => {
      typed.current = text.trim()
      go({ q: typed.current || null }, { replace: true })
    }, 250)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing starts the timer
  }, [text])
  // Skipped for our own updates, which can land after the next key press.
  useEffect(() => { if (query !== typed.current) { typed.current = query; setText(query) } }, [query])

  useEffect(() => {
    if (!query) return
    let active = true
    searchLearning(query)
      .then((rows) => { if (active) setHits({ query, rows, failed: false }) })
      .catch((err) => { console.error('[Learning] search failed:', err); if (active) setHits({ query, rows: [], failed: true }) })
    return () => { active = false }
  }, [query])

  const snippets = useMemo(() => new Map(query ? hits?.rows.map((h) => [h.id, h.snippet]) : []), [hits, query])

  // Everything in the current topic and search, before tag and format narrow it.
  const inScope = useMemo(() => {
    const byId = new Map(cards.map((c) => [c.id, c]))
    const list = query ? (hits?.rows ?? []).flatMap((h) => byId.get(h.id) ?? []) : cards
    return topic ? list.filter((c) => c.topic === topic) : list
  }, [cards, hits, query, topic])

  const results = useMemo(() => {
    const list = inScope.filter((c) =>
      (!tag || c.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) && (format === 'all' || resourceFormats(c).includes(format)))
    if (sort === 'title') return list.sort((a, b) => a.title.localeCompare(b.title))
    // Search results are already in order of relevance.
    return query ? list : list.sort((a, b) => Number(b.is_featured) - Number(a.is_featured))
  }, [inScope, tag, format, sort, query])

  const tags = useMemo(() => countTags(inScope), [inScope])
  const browsing = !!(topic || tag || query)
  const searching = !!query && hits?.query !== query
  const selectTag = (t: string) => go({ tag: t.toLowerCase() === tag?.toLowerCase() ? null : t })
  const goHome = () => { setText(''); setFormat('all'); go({ topic: null, tag: null, q: null }) }
  const selectTopic = (t: LearningTopic | null) => { if (!t) return goHome(); setFormat('all'); go({ topic: t, tag: null }) }

  const loader = <div className="py-20 flex justify-center"><Loader size={28} className="animate-spin text-navy" /></div>

  return (
    <div ref={topRef} className="space-y-6 max-w-6xl scroll-mt-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
            {browsing ? <Link href="/members/learning" onClick={(e) => { if (isPlainClick(e)) { e.preventDefault(); goHome() } }} className="hover:underline">Learning Resources</Link> : 'Learning Resources'}
          </h1>
          <p className="text-sm text-foreground/80 mt-1">Colorectal revision notes and teaching materials, shared by members.</p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link href="/members/learning/mine" className="lr-button lr-button-quiet"><FolderOpen size={16} /> My contributions</Link>
          <Link href={`/members/learning/contribute${topic ? `?topic=${topic}` : ''}`} className="lr-button"><Plus size={16} /> Contribute</Link>
        </div>
      </div>

      <div className="relative">
        <Search size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/60 pointer-events-none" />
        <input
          type="text" role="searchbox" aria-label="Search learning resources" value={text} onChange={(e) => setText(e.target.value)}
          placeholder={topic ? `Search ${LEARNING_TOPICS[topic].label.toLowerCase()}` : 'Search titles, tags and text'}
          className="w-full h-13 pl-12 pr-12 rounded-lg border border-border bg-white text-base outline-none focus:border-navy focus:ring-2 focus:ring-navy/15"
        />
        {text && <button type="button" onClick={() => { setText('') }} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-foreground/60 hover:text-foreground"><X size={18} /></button>}
      </div>

      {status === 'error' ? (
        <Empty title="We couldn’t load the learning resources" text="Please refresh the page to try again." />
      ) : !browsing ? (
        <>
          <nav aria-label="Topics" className="grid grid-cols-2 min-[360px]:grid-cols-3 gap-x-2 gap-y-3 sm:gap-x-4 sm:gap-y-5">
            {LEARNING_TOPIC_KEYS.map((key) => {
              const { icon: Icon, label, description } = LEARNING_TOPICS[key]
              const count = cards.filter((c) => c.topic === key).length
              return (
                <Link key={key} href={topicHref(key)} style={topicStyle(key)} className="lr-tile"
                  onClick={(e) => { if (isPlainClick(e)) { e.preventDefault(); selectTopic(key) } }}>
                  <Icon aria-hidden className="lr-tile-icon" strokeWidth={1.5} />
                  <span className="lr-tile-title">{label}</span>
                  <span className="hidden md:block text-[13px] leading-snug mt-1.5 pr-10">{description}</span>
                  <span className="mt-auto pt-2 text-[11px] sm:text-[13px] font-semibold">{status === 'ready' ? (count ? plural(count) : 'Nothing yet') : ' '}</span>
                </Link>
              )
            })}
          </nav>

          {status === 'loading' ? loader : cards.length === 0 ? (
            <Empty title="No resources have been published yet" text="Share your revision notes, slides or a teaching video to get the library started."
              action={<Link href="/members/learning/contribute" className="lr-button"><PenLine size={16} /> Contribute the first one</Link>} />
          ) : (
            <>
              {tags.length > 0 && (
                <section>
                  <h2 className="text-lg font-bold text-foreground mb-3">Browse by tag</h2>
                  <TagRow tags={tags.slice(0, 14)} active={null} onSelect={selectTag} />
                </section>
              )}
              <section>
                <h2 className="text-lg font-bold text-foreground mb-3">Latest resources</h2>
                <CardGrid cards={results.slice(0, 9)} onTag={selectTag} />
              </section>
            </>
          )}
        </>
      ) : (
        <>
          <TopicNav active={topic} onSelect={selectTopic} />

          {topic && (
            <header style={topicStyle(topic)} className="lr-banner">
              <TopicBannerIcon topic={topic} />
              <h2 className="text-2xl sm:text-3xl font-bold">{LEARNING_TOPICS[topic].label}</h2>
              <p className="text-sm sm:text-base mt-1 max-w-3xl pr-16">{LEARNING_TOPICS[topic].description}</p>
            </header>
          )}

          {tags.length > 0 && <TagRow tags={tag && !tags.slice(0, 16).some(([t]) => t.toLowerCase() === tag.toLowerCase()) ? [[tag, 0], ...tags.slice(0, 15)] : tags.slice(0, 16)} active={tag} onSelect={selectTag} />}

          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-bold text-foreground mr-auto" aria-live="polite">
              {status === 'loading' || searching ? 'Searching…' : (
                <>{plural(results.length)}{query && <> for “{query}”</>}{tag && <> tagged “{tag}”</>}</>
              )}
            </h2>
            {query && topic && <button type="button" onClick={() => go({ topic: null })} className="text-sm font-semibold text-navy underline">Search all topics</button>}
            <div className="flex gap-3">
              <select aria-label="Type of resource" value={format} onChange={(e) => { setFormat(e.target.value as typeof format); setShown(PAGE_SIZE) }} className="lr-select">
                <option value="all">All types</option>
                {(Object.keys(LEARNING_FORMATS) as LearningFormat[]).map((f) => <option key={f} value={f}>{LEARNING_FORMATS[f].plural}</option>)}
              </select>
              <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="lr-select">
                <option value="newest">{query ? 'Best match' : 'Newest first'}</option>
                <option value="title">A to Z</option>
              </select>
            </div>
          </div>

          {status === 'loading' || (searching && !hits) ? loader : hits?.failed && query ? (
            <Empty title="The search didn’t work" text="Please try again in a moment." />
          ) : results.length === 0 ? (
            topic && !query && !tag && format === 'all'
              ? <Empty title={`Nothing on ${LEARNING_TOPICS[topic].label.toLowerCase()} yet`} text="If you have notes, slides or a video on this, other members would find them useful."
                  action={<Link href={`/members/learning/contribute?topic=${topic}`} className="lr-button"><PenLine size={16} /> Contribute</Link>} />
              : <Empty title="No resources match" text={query ? 'Check the spelling, or try fewer words.' : 'Try another tag or type of resource.'}
                  action={(tag || format !== 'all') && <button type="button" onClick={() => { setFormat('all'); go({ tag: null }) }} className="lr-button lr-button-quiet">Clear filters</button>} />
          ) : (
            <>
              <CardGrid cards={results.slice(0, shown)} snippets={snippets} onTag={selectTag} />
              {results.length > shown && <div className="text-center"><button type="button" onClick={() => setShown((n) => n + PAGE_SIZE)} className="lr-button">Show more</button></div>}
            </>
          )}
        </>
      )}
    </div>
  )
}

function TopicBannerIcon({ topic }: { topic: LearningTopic }) {
  const Icon = LEARNING_TOPICS[topic].icon
  return <Icon aria-hidden className="lr-tile-icon" strokeWidth={1.5} />
}

function CardGrid({ cards, snippets, onTag }: { cards: LearningCard[]; snippets?: Map<string, string | null>; onTag: (tag: string) => void }) {
  return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-6">
      {cards.map((c) => <ResourceCard key={c.id} resource={c} snippet={snippets?.get(c.id)} onTag={onTag} />)}
    </div>
  )
}

function TagRow({ tags, active, onSelect }: { tags: [string, number][]; active: string | null; onSelect: (tag: string) => void }) {
  return (
    <div role="group" aria-label="Filter by tag" className="flex flex-wrap gap-2">
      {tags.map(([t, count]) => {
        const on = t.toLowerCase() === active?.toLowerCase()
        return (
          <button key={t} type="button" aria-pressed={on} onClick={() => onSelect(t)} className="lr-tag lr-tag-lg">
            {t} {on ? <X size={13} className="inline -mt-0.5" /> : <span className="opacity-60">{count}</span>}
          </button>
        )
      })}
    </div>
  )
}

function Empty({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-foreground/25 bg-white/60 px-6 py-14 text-center">
      <p className="font-bold text-foreground">{title}</p>
      <p className="text-sm text-foreground/80 mt-1">{text}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  )
}
