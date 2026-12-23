'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, ExternalLink, Loader, Mail } from 'lucide-react'
import { paperStyle } from '@/components/bulletin/notice-card'
import { BULLETIN_CATEGORIES, formatDay, formatDayRange, londonToday, type BulletinPost } from '@/lib/bulletin'
import { sanitizeHtml } from '@/lib/rich-text'
import { createClient } from '@/lib/supabase/client'

export default function BulletinNoticePage() {
  const { slug } = useParams<{ slug: string }>()
  const [post, setPost] = useState<BulletinPost | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    // No status filter: members can only read live notices, and admins use
    // this page to preview the rest.
    createClient().from('bulletin_posts').select('*').eq('slug', slug).maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error('[Bulletin] load failed:', error.message)
        setPost(data as BulletinPost | null)
        setStatus(error ? 'error' : 'ready')
      })
  }, [slug])

  const back = (
    <Link href="/members/bulletin" className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:underline">
      <ArrowLeft size={15} /> Bulletin board
    </Link>
  )

  if (status === 'loading') return <div className="py-24 flex justify-center"><Loader size={28} className="animate-spin text-navy" /></div>
  if (!post) {
    return (
      <div className="space-y-4">
        {back}
        <div className="bb-cork px-4 py-16">
          <div className="bb-paper max-w-sm mx-auto p-8 text-center" style={{ '--paper': '#FFFFFF', '--pin': '#D92D20' } as React.CSSProperties}>
            <h1 className="font-bold text-navy">{status === 'error' ? 'We couldn’t load this notice' : 'This notice has been taken down'}</h1>
            <p className="text-sm mt-1">{status === 'error' ? 'Please refresh the page to try again.' : 'It may have closed or finished.'}</p>
          </div>
        </div>
      </div>
    )
  }

  const config = BULLETIN_CATEGORIES[post.category]
  const facts: [string, string | null | undefined][] = [
    ['Dates', post.starts_on && formatDayRange(post.starts_on, post.ends_on)],
    [config.closesLabel, post.closes_on && formatDay(post.closes_on)],
    [config.organisationLabel, post.organisation],
    ['Location', post.location],
    ...config.details.map((d): [string, string | undefined] => [d.label, post.details?.[d.key]]),
    ['Contact', post.contact_name],
  ]
  const shownFacts = facts.filter((f): f is [string, string] => !!f[1])
  const live = post.status === 'published' && post.expires_on >= londonToday()

  return (
    <div className="space-y-4">
      {back}
      {!live && (
        <p className="text-sm font-semibold bg-amber-100 text-amber-900 border border-amber-300 rounded-md px-4 py-2.5">
          Admin preview: members can&rsquo;t see this notice ({post.status === 'published' ? 'expired' : post.status}).
        </p>
      )}
      <div className="bb-cork px-3 sm:px-8 py-8 sm:py-10">
        <article className="bb-paper max-w-3xl mx-auto px-5 sm:px-10 py-8 sm:py-10" style={paperStyle(post.category)}>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">{config.label}</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy leading-tight mt-1.5 break-words">{post.title}</h1>
          {post.published_at && <p className="text-xs text-black/60 mt-2">Pinned {formatDay(post.published_at.slice(0, 10))}</p>}

          {shownFacts.length > 0 && (
            <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 my-6 p-4 bg-white/60 border-l-4 border-[var(--ink)]">
              {shownFacts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink)]">{label}</dt>
                  <dd className="text-sm font-medium break-words">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {post.image_url && <img src={post.image_url} alt="" className="max-h-[420px] max-w-full mx-auto my-6 border-8 border-white shadow-md" />}

          <div className="bb-body mt-6">
            {post.body_html ? <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.body_html) }} /> : <p>{post.summary}</p>}
          </div>

          {(post.link_url || post.contact_email) && (
            <div className="flex flex-wrap gap-3 mt-8 pt-6 border-t border-dashed border-black/25">
              {post.link_url && (
                <a href={post.link_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-navy text-white text-sm font-semibold hover:bg-navy/90">
                  {config.action} <ExternalLink size={15} />
                </a>
              )}
              {post.contact_email && (
                <a href={`mailto:${post.contact_email}`} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-white border border-navy/30 text-navy text-sm font-semibold hover:bg-navy/5 break-all">
                  <Mail size={15} className="shrink-0" /> {post.contact_email}
                </a>
              )}
            </div>
          )}
        </article>
      </div>
      <p className="text-xs text-foreground/70">Notices are shared for members&rsquo; information. The Dukes&rsquo; Club does not run or endorse external events, studies or vacancies.</p>
    </div>
  )
}
