'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Loader, PenLine } from 'lucide-react'
import { ArticleBody } from '@/components/learning/article-body'
import { Attachments } from '@/components/learning/attachments'
import { ResourceCard } from '@/components/learning/resource-card'
import { ReviewPanel } from '@/components/learning/review-panel'
import { TopicNav, topicHref } from '@/components/learning/topic-nav'
import {
  LEARNING_TOPICS, docHeadings, formatDate, resourcePaths, tagHref, topicStyle, type LearningCard, type LearningResource,
} from '@/lib/learning'
import { loadPublishedCards, loadResource } from '@/lib/learning-data'
import { useSignedUrls } from '@/lib/learning-files'
import { useAuth } from '@/lib/use-auth'

export default function LearningResourcePage() {
  const { slug } = useParams<{ slug: string }>()
  const { user, isEditor } = useAuth()
  const [resource, setResource] = useState<LearningResource | null>(null)
  const [live, setLive] = useState<LearningResource | null>(null)
  const [others, setOthers] = useState<LearningCard[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    let active = true
    ;(async () => {
      const row = await loadResource(slug)
      const original = row?.revises_id ? await loadResource(row.revises_id) : null
      if (!active) return
      setResource(row)
      setLive(original)
      setStatus('ready')
      if (row?.status === 'published') loadPublishedCards().then((c) => { if (active) setOthers(c) }).catch(() => {})
    })().catch((err) => {
      console.error('[Learning] load failed:', err)
      if (active) setStatus('error')
    })
    return () => { active = false }
  }, [slug])

  const paths = useMemo(() => (resource ? resourcePaths(resource) : []), [resource])
  const { urls, ready } = useSignedUrls(paths)

  // Closest matches: shared tags count for more than the same topic.
  const related = useMemo(() => {
    if (!resource) return []
    const mine = new Set(resource.tags.map((t) => t.toLowerCase()))
    const score = (c: LearningCard) => c.tags.filter((t) => mine.has(t.toLowerCase())).length * 2 + Number(c.topic === resource.topic)
    return others.filter((c) => c.id !== resource.id && score(c) > 0).sort((a, b) => score(b) - score(a)).slice(0, 3)
  }, [others, resource])

  if (status === 'loading') return <div className="py-24 flex justify-center"><Loader size={28} className="animate-spin text-navy" /></div>
  if (!resource) {
    return (
      <div className="max-w-6xl space-y-5">
        <TopicNav />
        <div className="rounded-xl bg-white border border-border px-6 py-16 text-center">
          <h1 className="font-bold text-navy">{status === 'error' ? 'We couldn’t load this resource' : 'This resource isn’t available'}</h1>
          <p className="text-sm mt-1">{status === 'error' ? 'Please refresh the page to try again.' : 'It may have been taken down, or the link may be wrong.'}</p>
          <Link href="/members/learning" className="lr-button mt-5"><ArrowLeft size={15} /> All learning resources</Link>
        </div>
      </div>
    )
  }

  const topic = LEARNING_TOPICS[resource.topic]
  const headings = docHeadings(resource.body)
  const editedLater = resource.edited_at && resource.edited_at !== resource.published_at
  const attachments = resource.attachments.length > 0 && <Attachments items={resource.attachments} urls={urls} ready={ready} />
  const isLive = resource.status === 'published'

  const contents = (className: string) => (
    <ol className={className}>
      {headings.map((h) => (
        <li key={h.id} className={h.level === 3 ? 'pl-3.5' : 'font-semibold'}>
          <a href={`#${h.id}`} className="block py-1 leading-snug hover:underline">{h.text}</a>
        </li>
      ))}
    </ol>
  )

  return (
    <div style={topicStyle(resource.topic)} className="max-w-6xl space-y-5">
      <TopicNav active={resource.topic} />
      {!isLive && <ReviewPanel key={resource.id} resource={resource} live={live} canReview={isEditor} isAuthor={resource.author_id === user?.id} />}

      <article>
        <header className="lr-banner !rounded-b-none sm:!px-8 sm:!py-7">
          <topic.icon aria-hidden className="lr-tile-icon hidden sm:block" strokeWidth={1.5} />
          <Link href={topicHref(resource.topic)} className="text-sm font-semibold hover:underline">{topic.label}</Link>
          <h1 className="text-2xl sm:text-[34px] font-bold leading-tight mt-1 max-w-3xl break-words">{resource.title}</h1>
          {resource.summary && <p className="text-[15px] sm:text-base leading-relaxed mt-2.5 max-w-2xl sm:pr-10">{resource.summary}</p>}
        </header>

        <div className="bg-white border border-t-0 border-border rounded-b-[10px] px-4 sm:px-8 pt-4 pb-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pb-4 mb-6 border-b border-border">
            <p className="text-sm text-foreground/80 mr-auto">
              {[resource.author?.full_name && `By ${resource.author.full_name}`, isLive && formatDate(resource.published_at)].filter(Boolean).join(', ')}
              {isLive && editedLater && <>. Updated {formatDate(resource.edited_at)}{resource.last_editor?.full_name && resource.last_editor.full_name !== resource.author?.full_name && ` by ${resource.last_editor.full_name}`}</>}
            </p>
            {isLive && <Link href={`/members/learning/contribute?edit=${resource.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy hover:underline"><PenLine size={14} /> Suggest an edit</Link>}
            {resource.tags.length > 0 && (
              <ul className="flex flex-wrap gap-1.5 w-full">
                {resource.tags.map((t) => <li key={t}><Link href={tagHref(t)} className="lr-tag inline-block">{t}</Link></li>)}
              </ul>
            )}
          </div>

          <div className={headings.length > 2 ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_220px] lg:gap-10' : ''}>
            {headings.length > 2 && (
              <nav aria-label="Contents" className="lg:order-2 mb-6 lg:mb-0 text-sm">
                <details className="lg:hidden rounded-lg bg-[var(--lr-tint)] px-4 py-3">
                  <summary className="font-bold cursor-pointer">Contents</summary>
                  {contents('mt-2')}
                </details>
                <div className="hidden lg:block sticky top-0 max-h-[80vh] overflow-y-auto rounded-lg bg-[var(--lr-tint)] px-4 py-3.5">
                  <p className="font-bold mb-1.5 text-[var(--lr)]">Contents</p>
                  {contents('')}
                </div>
              </nav>
            )}
            <div className="min-w-0 max-w-3xl space-y-8">
              {resource.kind === 'upload' && attachments}
              {resource.body && <ArticleBody doc={resource.body} urls={ready ? urls : {}} />}
              {resource.kind === 'article' && attachments && <section><h2 className="text-lg font-bold text-navy mb-3">Files and videos</h2>{attachments}</section>}
            </div>
          </div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="pt-2">
          <h2 className="text-lg font-bold text-foreground mb-3">Related resources</h2>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-6">
            {related.map((c) => <ResourceCard key={c.id} resource={c} />)}
          </div>
        </section>
      )}
      <p className="text-xs text-foreground/80">Written by members for revision. Check current guidelines and local policy before using it in practice.</p>
    </div>
  )
}
