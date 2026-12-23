'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader, Search } from 'lucide-react'
import { NoticeCard } from '@/components/bulletin/notice-card'
import {
  BULLETIN_CARD_COLUMNS, BULLETIN_CATEGORIES, BULLETIN_CATEGORY_KEYS, bulletinDeadline, londonToday,
  type BulletinCard, type BulletinCategory,
} from '@/lib/bulletin'
import { createClient } from '@/lib/supabase/client'

const PAGE_SIZE = 12

export default function BulletinBoardPage() {
  const [posts, setPosts] = useState<BulletinCard[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [category, setCategory] = useState<BulletinCategory | 'all'>('all')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'newest' | 'soonest'>('newest')
  const [shown, setShown] = useState(PAGE_SIZE)
  const today = londonToday()

  useEffect(() => {
    // The access policy already limits members to live notices. The filters
    // are for admins, who can read drafts and expired ones too.
    createClient()
      .from('bulletin_posts')
      .select(BULLETIN_CARD_COLUMNS)
      .eq('status', 'published')
      .gte('expires_on', londonToday())
      .order('published_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) console.error('[Bulletin] load failed:', error.message)
        setPosts((data as unknown as BulletinCard[]) || [])
        setStatus(error ? 'error' : 'ready')
      })
  }, [])

  const matching = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return posts
    return posts.filter((p) =>
      [p.title, p.summary, p.organisation, p.location, ...Object.values(p.details || {})]
        .some((v) => v?.toLowerCase().includes(q)))
  }, [posts, search])

  const visible = useMemo(() => {
    const list = category === 'all' ? [...matching] : matching.filter((p) => p.category === category)
    const deadline = (p: BulletinCard) => bulletinDeadline(p, today) ?? '9999'
    // Array sort is stable, so ties keep the newest-first order from the query.
    if (sort === 'soonest') list.sort((a, b) => deadline(a).localeCompare(deadline(b)))
    return list.sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
  }, [matching, category, sort, today])

  const tabs = [
    { key: 'all' as const, label: 'Everything', count: matching.length, paper: '#FFFFFF' },
    ...BULLETIN_CATEGORY_KEYS.map((key) => ({
      key,
      label: BULLETIN_CATEGORIES[key].plural,
      count: matching.filter((p) => p.category === key).length,
      paper: BULLETIN_CATEGORIES[key].paper,
    })),
  ]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Community Bulletin Board</h1>
        <p className="text-sm text-muted-foreground mt-1">External events and courses, surveys, research and jobs for Dukes&rsquo; Club members.</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground/50" />
          <input
            type="search" aria-label="Search notices" placeholder="Search notices..." value={search}
            onChange={(e) => { setSearch(e.target.value); setShown(PAGE_SIZE) }}
            className="w-full h-10 pl-9 pr-3 rounded-md border bg-white text-base sm:text-sm"
          />
        </div>
        <select aria-label="Sort notices" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-10 px-3 rounded-md border bg-white text-base sm:text-sm">
          <option value="newest">Newest first</option>
          <option value="soonest">Soonest date first</option>
        </select>
      </div>

      <div className="bb-cork px-4 sm:px-6 pt-5 pb-8">
        <div className="flex flex-wrap gap-2 mb-8" role="group" aria-label="Filter by category">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => { setCategory(t.key); setShown(PAGE_SIZE) }}
              aria-pressed={category === t.key}
              style={category === t.key ? undefined : { background: t.paper }}
              className={`px-3 py-1.5 text-[13px] font-semibold rounded-[2px] shadow-md ${category === t.key ? 'bg-navy text-white' : 'text-navy hover:brightness-95'}`}
            >
              {t.label} <span className="opacity-70">{status === 'ready' ? t.count : ''}</span>
            </button>
          ))}
        </div>

        {status === 'loading' ? (
          <div className="py-24 flex justify-center"><Loader size={28} className="animate-spin text-navy" /></div>
        ) : visible.length === 0 ? (
          <div className="bb-paper max-w-sm mx-auto my-14 p-8 text-center" style={{ '--paper': '#FFFFFF', '--pin': '#D92D20' } as React.CSSProperties}>
            <p className="font-bold text-navy">
              {status === 'error' ? 'We couldn’t load the board' : posts.length === 0 ? 'Nothing on the board yet' : 'No notices match'}
            </p>
            <p className="text-sm mt-1">
              {status === 'error' ? 'Please refresh the page to try again.' : posts.length === 0 ? 'New notices will appear here, and in your round-up email.' : 'Try another category or search.'}
            </p>
          </div>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-8 items-start">
              {visible.slice(0, shown).map((p, i) => <NoticeCard key={p.id} post={p} index={i} today={today} />)}
            </div>
            {visible.length > shown && (
              <div className="text-center mt-10">
                <button onClick={() => setShown((n) => n + PAGE_SIZE)} className="px-5 py-2.5 bg-navy text-white text-sm font-semibold rounded-md shadow-md">Show more notices</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
