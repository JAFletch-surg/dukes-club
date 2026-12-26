'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Check, Loader, PenLine, RotateCcw, Undo2 } from 'lucide-react'
import { LEARNING_TOPICS, diffLines, docLines, formatDate, resourceHref, type LearningResource } from '@/lib/learning'
import { publishResource, sendBackResource } from '@/lib/learning-data'

/**
 * Shown above a resource that is not live. The author sees where it has got
 * to; an admin can read it exactly as members will and decide on it here.
 */
export function ReviewPanel({ resource, live, canReview, isAuthor }: {
  resource: LearningResource
  /** For a suggested edit or an earlier version, the page it belongs to. */
  live: LearningResource | null
  canReview: boolean
  isAuthor: boolean
}) {
  const router = useRouter()
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { status } = resource

  const act = async (run: () => Promise<string>) => {
    setBusy(true)
    setError(null)
    try { router.push(await run()) } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }
  const publish = () => act(async () => `/members/learning/${await publishResource(resource)}`)
  const sendBack = () => act(async () => { await sendBackResource(resource.id, note ?? ''); return '/admin/learning' })

  const name = resource.author?.full_name || 'a former member'
  const heading =
    status === 'draft' ? 'This is your draft. Only you can see it.'
    : status === 'pending' ? (isAuthor && !canReview ? 'Waiting for approval. Only you and the admins can see this.' : `Submitted by ${name} on ${formatDate(resource.submitted_at)}. Members can’t see it yet.`)
    : status === 'changes' ? (isAuthor ? 'The admins have asked for some changes before this is published.' : `Sent back to ${name}. Members can’t see it.`)
    : status === 'superseded' ? `An earlier version of this resource, replaced on ${formatDate(resource.status_changed_at)}.`
    : 'Taken down. Members can’t see it.'
  const publishLabel = status === 'superseded' ? 'Restore this version' : status === 'archived' ? 'Put back' : live ? 'Approve edit' : 'Approve and publish'
  const canEdit = (isAuthor && ['draft', 'pending', 'changes'].includes(status)) || (canReview && ['pending', 'changes'].includes(status))
  const outOfDate = live && status !== 'superseded' && resource.base_version !== null && resource.base_version !== live.version

  return (
    <section aria-label="Review" className="rounded-xl border border-amber-300 bg-amber-50 text-amber-950 p-4 sm:p-5 space-y-3.5">
      <div>
        <p className="font-bold">{heading}</p>
        {live && <p className="text-sm mt-1">{status === 'superseded' ? 'Current version' : 'A suggested edit to'}: <Link href={resourceHref(live)} className="font-semibold underline">{live.title}</Link></p>}
      </div>

      {resource.edit_note && status !== 'superseded' && <p className="text-sm"><span className="font-bold">What changed and why: </span>{resource.edit_note}</p>}
      {resource.review_note && <p className="text-sm whitespace-pre-line"><span className="font-bold">Note from the admins: </span>{resource.review_note}</p>}
      {outOfDate && canReview && (
        <p className="text-sm font-semibold flex gap-2"><AlertTriangle size={17} className="shrink-0 mt-0.5" /> The published page has changed since this edit was written. Approving it will replace those later changes.</p>
      )}
      {live && status !== 'superseded' && <Changes before={live} after={resource} />}
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}

      {note !== null ? (
        <div className="space-y-2.5">
          <label htmlFor="lr-note" className="block text-sm font-bold">What does {name} need to change?</label>
          <textarea id="lr-note" autoFocus rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="w-full p-3 text-base sm:text-sm rounded-lg border border-amber-300 bg-white" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={sendBack} disabled={busy || !note.trim()} className="lr-button">{busy ? <Loader size={15} className="animate-spin" /> : <Undo2 size={15} />} Send back</button>
            <button type="button" onClick={() => setNote(null)} disabled={busy} className="lr-button lr-button-quiet">Cancel</button>
          </div>
        </div>
      ) : (canReview && status !== 'draft') || canEdit ? (
        <div className="flex flex-wrap gap-2">
          {canReview && status !== 'draft' && (
            <button type="button" onClick={publish} disabled={busy} className="lr-button">
              {busy ? <Loader size={15} className="animate-spin" /> : status === 'superseded' ? <RotateCcw size={15} /> : <Check size={15} />} {publishLabel}
            </button>
          )}
          {canReview && status === 'pending' && !isAuthor && <button type="button" onClick={() => setNote('')} disabled={busy} className="lr-button lr-button-quiet"><Undo2 size={15} /> Send back</button>}
          {canEdit && <Link href={`/members/learning/contribute?id=${resource.id}`} className="lr-button lr-button-quiet"><PenLine size={15} /> {isAuthor && status === 'draft' ? 'Continue writing' : 'Edit'}</Link>}
        </div>
      ) : null}
    </section>
  )
}

/** What a suggested edit would change, so it can be judged without rereading the page. */
function Changes({ before, after }: { before: LearningResource; after: LearningResource }) {
  const files = (r: LearningResource) => r.attachments.map((a) => a.name).join(', ')
  const fields = ([
    ['Title', before.title, after.title],
    ['Topic', LEARNING_TOPICS[before.topic].label, LEARNING_TOPICS[after.topic].label],
    ['Summary', before.summary ?? '', after.summary ?? ''],
    ['Tags', before.tags.join(', '), after.tags.join(', ')],
    ['Files', files(before), files(after)],
  ] as const).filter(([, a, b]) => a !== b)
  const lines = diffLines(docLines(before.body), docLines(after.body)).filter((l) => l.type !== 'same')

  return (
    <div className="rounded-lg bg-white border border-amber-200 p-3.5 text-sm space-y-2 max-h-96 overflow-y-auto">
      <p className="font-bold">Changes</p>
      {fields.map(([label, a, b]) => (
        <div key={label}>
          <span className="font-semibold">{label}: </span>
          {a && <del className="bg-red-50 text-red-800">{a}</del>} {b && <ins className="bg-green-50 text-green-800 no-underline">{b}</ins>}
        </div>
      ))}
      {lines.map((l, i) => l.type === 'added'
        ? <p key={i} className="bg-green-50 text-green-800 px-2 py-1 rounded"><span aria-label="Added">+</span> {l.text}</p>
        : <p key={i} className="bg-red-50 text-red-800 px-2 py-1 rounded"><span aria-label="Removed">−</span> <del>{l.text}</del></p>)}
      {fields.length + lines.length === 0 && <p>No changes to the wording. Formatting may have changed.</p>}
    </div>
  )
}
