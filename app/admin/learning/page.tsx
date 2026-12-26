'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, Archive, GraduationCap, Loader, Plus, RotateCcw, Star, Trash2 } from 'lucide-react'
import {
  LEARNING_LIST_COLUMNS, LEARNING_TOPICS, LEARNING_TOPIC_KEYS, formatDate, missingLearningTable, resourceHref,
  type LearningListItem, type LearningStatus, type LearningTopic,
} from '@/lib/learning'
import { deleteResource, publishResource } from '@/lib/learning-data'
import { createClient } from '@/lib/supabase/client'

const inputCls = 'w-full px-3.5 py-2.5 border-[1.5px] border-[#D1D1D6] rounded-[10px] text-base sm:text-sm text-black bg-white outline-none focus:border-navy'
const iconBtn = 'p-1.5 text-[#504F58] hover:text-navy disabled:opacity-40'

const VIEWS: { status: LearningStatus; label: string; empty: string }[] = [
  { status: 'pending', label: 'Awaiting approval', empty: 'Nothing is waiting for approval' },
  { status: 'published', label: 'Published', empty: 'Nothing has been published yet' },
  { status: 'changes', label: 'Sent back', empty: 'Nothing is with its author for changes' },
  { status: 'archived', label: 'Taken down', empty: 'Nothing has been taken down' },
  { status: 'superseded', label: 'Earlier versions', empty: 'Earlier versions appear here once a published page has been edited' },
]

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong')

export default function LearningAdmin() {
  const [items, setItems] = useState<LearningListItem[]>([])
  const [state, setState] = useState<'loading' | 'ready'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<LearningStatus>('pending')
  const [topic, setTopic] = useState<LearningTopic | 'all'>('all')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null)
  const showToast = (msg: string, ok = true) => { setToast({ msg, ok }); setTimeout(() => setToast(null), 4000) }

  const load = useCallback(async () => {
    // An admin's own drafts are readable too; they belong in My contributions.
    const { data, error } = await createClient().from('learning_resources').select(LEARNING_LIST_COLUMNS)
      .neq('status', 'draft').order('status_changed_at', { ascending: false })
    setItems((data as unknown as LearningListItem[]) ?? [])
    setError(error?.message ?? null)
    setState('ready')
  }, [])
  useEffect(() => { load() }, [load])

  const act = async (r: LearningListItem, run: () => Promise<unknown>, done: string) => {
    setBusy(r.id)
    try { await run(); showToast(done) } catch (err) { showToast(errorMessage(err), false) }
    await load()
    setBusy(null)
  }
  const patch = async (id: string, changes: Record<string, unknown>) => {
    const { error } = await createClient().from('learning_resources').update(changes).eq('id', id)
    if (error) throw new Error(error.message)
  }
  const takeDown = (r: LearningListItem) => {
    if (confirm(`Take “${r.title}” down? You can put it back later.`)) act(r, () => patch(r.id, { status: 'archived' }), 'Taken down')
  }
  const remove = (r: LearningListItem) => {
    if (confirm(`Permanently delete “${r.title}” and its files? This can’t be undone.`)) act(r, () => deleteResource(r.id), 'Deleted')
  }

  const q = search.trim().toLowerCase()
  const count = (s: LearningStatus) => items.filter((r) => r.status === s).length
  const shown = items.filter((r) => r.status === view && (topic === 'all' || r.topic === topic) &&
    (!q || [r.title, r.author?.full_name, ...r.tags].some((v) => v?.toLowerCase().includes(q))))
  // Longest wait first; everything else is newest first.
  if (view === 'pending') shown.reverse()

  return (
    <div>
      {toast && <div role="status" className={`fixed top-4 right-4 z-[200] px-5 py-3 rounded-xl text-white text-sm font-semibold shadow-lg ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>{toast.msg}</div>}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[28px] font-bold text-navy">Learning Resources</h1>
          <p className="text-sm text-[#504F58] mt-1">Open a submission to read it, then approve it or send it back. <Link href="/members/learning" className="font-semibold text-navy underline">View the library</Link></p>
        </div>
        <Link href="/members/learning/contribute" className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-navy text-navy-foreground rounded-xl text-sm font-semibold shrink-0"><Plus size={16} strokeWidth={2.5} /> New Resource</Link>
      </div>

      <div className="flex overflow-x-auto p-1 bg-white border border-[#D1D1D6] rounded-[10px] mb-3 lg:w-fit" role="group" aria-label="Show">
        {VIEWS.map((v) => (
          <button key={v.status} onClick={() => setView(v.status)} aria-pressed={view === v.status} className={`px-3 py-1.5 rounded-md text-[13px] font-semibold whitespace-nowrap ${view === v.status ? 'bg-navy text-white' : 'text-[#504F58]'}`}>
            {v.label} ({count(v.status)})
          </button>
        ))}
      </div>
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <select aria-label="Filter by topic" className={`${inputCls} sm:w-52`} value={topic} onChange={(e) => setTopic(e.target.value as typeof topic)}>
          <option value="all">All topics</option>
          {LEARNING_TOPIC_KEYS.map((k) => <option key={k} value={k}>{LEARNING_TOPICS[k].label}</option>)}
        </select>
        <input aria-label="Search submissions" className={`${inputCls} sm:max-w-xs`} placeholder="Title, author or tag" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {state === 'loading' ? (
        <div className="py-20 flex justify-center"><Loader className="animate-spin text-[#999]" size={28} /></div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-[#D1D1D6] py-16 px-5 text-center">
          <AlertCircle size={36} className="mx-auto mb-3 text-red-600" />
          <p className="font-semibold text-[#181820]">Could not load the learning resources</p>
          <p className="text-[13px] text-[#504F58] mt-1">{missingLearningTable(error) ? 'This area has not been set up yet. Run supabase/create-learning-resources.sql in the Supabase SQL editor, then reload this page.' : error}</p>
        </div>
      ) : shown.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D1D1D6] py-16 px-5 text-center">
          <GraduationCap size={36} className="mx-auto mb-3 text-[#D1D1D6]" />
          <p className="font-semibold text-[#181820]">{count(view) > 0 ? 'Nothing matches' : VIEWS.find((v) => v.status === view)?.empty}</p>
        </div>
      ) : (
        <ul className="bg-white rounded-2xl border border-[#D1D1D6] divide-y divide-[#F1F1F3]">
          {shown.map((r) => {
            const t = LEARNING_TOPICS[r.topic]
            const live = r.revises_id ? items.find((i) => i.id === r.revises_id) : null
            return (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#181820] break-words"><Link href={resourceHref(r)} className="hover:underline">{r.title}</Link></p>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-xs text-[#504F58]">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold" style={{ background: t.tint, color: t.color }}>{t.label}</span>
                    {r.revises_id && <span className="font-semibold">{view === 'superseded' ? 'Earlier version' : 'Suggested edit'}{live && live.title !== r.title && ` of ${live.title}`}</span>}
                    <span>{r.author?.full_name ?? 'Former member'}</span>
                    <span>{view === 'pending' ? `Submitted ${formatDate(r.submitted_at)}` : view === 'published' ? `Published ${formatDate(r.published_at)}` : formatDate(r.status_changed_at)}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center">
                  {busy === r.id ? <Loader className="animate-spin m-1.5" size={16} /> : (
                    <>
                      {view === 'pending' && <Link href={resourceHref(r)} className="px-3.5 py-1.5 bg-navy text-white rounded-lg text-[13px] font-semibold">Review</Link>}
                      {view === 'published' && (
                        <>
                          <button onClick={() => act(r, () => patch(r.id, { is_featured: !r.is_featured }), r.is_featured ? 'No longer featured' : 'Featured at the top of the library')} aria-pressed={r.is_featured} aria-label={`Feature ${r.title}`} title="Feature at the top" className={iconBtn}>
                            <Star size={16} className={r.is_featured ? 'fill-gold text-gold' : ''} />
                          </button>
                          <button onClick={() => takeDown(r)} aria-label={`Take down ${r.title}`} title="Take down" className={iconBtn}><Archive size={16} /></button>
                        </>
                      )}
                      {view === 'archived' && <button onClick={() => act(r, () => publishResource(r), 'Back in the library')} aria-label={`Put back ${r.title}`} title="Put back" className={iconBtn}><RotateCcw size={16} /></button>}
                      {view !== 'published' && <button onClick={() => remove(r)} aria-label={`Delete ${r.title}`} title="Delete" className={`${iconBtn} hover:!text-red-600`}><Trash2 size={16} /></button>}
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
