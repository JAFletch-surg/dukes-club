'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowLeft, Eye, Loader, PenLine, Plus, Trash2 } from 'lucide-react'
import { TopicTab } from '@/components/learning/resource-card'
import { LEARNING_LIST_COLUMNS, formatDate, resourceHref, topicStyle, type LearningListItem, type LearningStatus } from '@/lib/learning'
import { deleteResource } from '@/lib/learning-data'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/use-auth'

const GROUPS: { status: LearningStatus[]; title: string }[] = [
  { status: ['changes'], title: 'Needs changes from you' },
  { status: ['draft'], title: 'Drafts' },
  { status: ['pending'], title: 'Waiting for approval' },
  { status: ['published'], title: 'Published' },
  { status: ['superseded'], title: 'Edits approved' },
  { status: ['archived'], title: 'Taken down' },
]

export default function MyContributionsPage() {
  return <Suspense><MyContributions /></Suspense>
}

function MyContributions() {
  const sent = useSearchParams().get('sent')
  const userId = useAuth().user?.id
  const [items, setItems] = useState<LearningListItem[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!userId) return
    const { data, error } = await createClient().from('learning_resources').select(LEARNING_LIST_COLUMNS)
      .eq('author_id', userId).order('updated_at', { ascending: false })
    if (error) console.error('[Learning] load failed:', error.message)
    setItems((data as unknown as LearningListItem[]) ?? [])
    setStatus(error ? 'error' : 'ready')
  }, [userId])
  useEffect(() => { load() }, [load])

  const remove = async (r: LearningListItem) => {
    if (!confirm(`Delete “${r.title}”? This can’t be undone.`)) return
    setDeleting(r.id)
    setError(null)
    try { await deleteResource(r.id) } catch (err) { setError(err instanceof Error ? err.message : 'It could not be deleted') }
    await load()
    setDeleting(null)
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link href="/members/learning" className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"><ArrowLeft size={15} /> Learning resources</Link>
        <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">My contributions</h1>
          <Link href="/members/learning/contribute" className="lr-button"><Plus size={16} /> Contribute</Link>
        </div>
      </div>

      {sent && <p role="status" className="rounded-xl bg-green-50 border border-green-300 text-green-900 px-4 py-3 text-sm font-medium">Thank you. It’s been sent to the admins, and we’ll email you when they’ve looked at it.</p>}
      {error && <p role="alert" className="rounded-xl bg-red-50 text-red-800 px-4 py-3 text-sm font-medium">{error}</p>}

      {status === 'loading' ? <div className="py-20 flex justify-center"><Loader size={28} className="animate-spin text-navy" /></div>
      : status === 'error' ? <p className="py-10 text-center font-semibold">We couldn’t load your contributions. Please refresh the page to try again.</p>
      : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-foreground/25 bg-white/60 px-6 py-14 text-center">
          <p className="font-bold">You haven’t contributed anything yet</p>
          <p className="text-sm mt-1">Notes you’ve already made for your own revision are a good place to start.</p>
        </div>
      ) : GROUPS.map(({ status: statuses, title }) => {
        const group = items.filter((r) => statuses.includes(r.status))
        if (group.length === 0) return null
        return (
          <section key={title}>
            <h2 className="text-base font-bold text-foreground mb-2">{title}</h2>
            <ul className="rounded-xl border border-border bg-white divide-y divide-border">
              {group.map((r) => {
                const editable = ['draft', 'pending', 'changes'].includes(r.status)
                return (
                  <li key={r.id} style={topicStyle(r.topic)} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5">
                    <div className="flex-1 min-w-[220px]">
                      <p className="font-semibold text-navy break-words"><Link href={resourceHref(r)} className="hover:underline">{r.title}</Link></p>
                      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-foreground/75 mt-1.5">
                        <span className="[&_.lr-tab]:rounded-md [&_.lr-tab]:py-0.5 [&_.lr-tab]:px-2"><TopicTab topic={r.topic} /></span>
                        {r.revises_id && <span>Suggested edit</span>}
                        <span>{r.status === 'published' ? `Published ${formatDate(r.published_at)}` : r.status === 'pending' ? `Sent ${formatDate(r.submitted_at)}` : `Last changed ${formatDate(r.updated_at)}`}</span>
                      </p>
                      {r.status === 'changes' && r.review_note && <p className="text-sm mt-2 p-2.5 rounded-lg bg-amber-50 text-amber-950 whitespace-pre-line">{r.review_note}</p>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {editable
                        ? <Link href={`/members/learning/contribute?id=${r.id}`} className="lr-button lr-button-quiet !py-1.5 !px-3 !text-[13px]"><PenLine size={14} /> {r.status === 'draft' ? 'Continue' : 'Edit'}</Link>
                        : <Link href={resourceHref(r)} className="lr-button lr-button-quiet !py-1.5 !px-3 !text-[13px]"><Eye size={14} /> View</Link>}
                      {editable && (
                        <button type="button" onClick={() => remove(r)} disabled={!!deleting} aria-label={`Delete ${r.title}`} className="p-2 text-foreground/70 hover:text-red-700">
                          {deleting === r.id ? <Loader size={16} className="animate-spin" /> : <Trash2 size={16} />}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
