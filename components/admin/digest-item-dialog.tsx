'use client'

import { useState } from 'react'
import { Loader, Send } from 'lucide-react'
import DigestItemEditor from '@/components/admin/digest-item-editor'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatDay, londonToday } from '@/lib/bulletin'
import {
  CUSTOM_TITLE_MAX, FULL_RUN_DAYS, buildCustomItem, type CustomItemForm, type DigestCustomItem,
} from '@/lib/emails/digest-custom'
import { customItemPreview } from '@/lib/emails/digest-template'

const inputCls = 'w-full px-3.5 py-2.5 border-[1.5px] border-[#D1D1D6] rounded-[10px] text-sm text-black bg-white outline-none focus:border-navy'
const labelCls = 'block text-[13px] font-bold text-[#181820] mb-1.5'
const hintCls = 'text-[12px] text-[#777] mt-1.5'
const quietBtn = 'px-4 py-2.5 rounded-lg text-sm font-semibold text-[#504F58] hover:bg-black/5 disabled:opacity-50'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.thedukesclub.org.uk'

const toForm = (item: DigestCustomItem | null): CustomItemForm => ({
  title: item?.title ?? '',
  body: item?.body ?? null,
  repeats: item?.repeats ?? false,
  starts_on: item?.starts_on ?? londonToday(),
  ends_on: item?.ends_on ?? '',
})

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000

/** Write or edit one custom item. Mounted afresh each time it is opened. */
export default function DigestItemDialog({ item, onSave, onClose }: {
  /** Null to write a new one. */
  item: DigestCustomItem | null
  /** Rejects with a message that can be shown. */
  onSave: (value: Omit<DigestCustomItem, 'id' | 'published_at'>) => Promise<void>
  onClose: () => void
}) {
  const [saved] = useState(() => toForm(item))
  const [form, setForm] = useState(saved)
  const [view, setView] = useState<'write' | 'preview'>('write')
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const set = (patch: Partial<CustomItemForm>) => { setForm((f) => ({ ...f, ...patch })); setLeaving(false) }
  const published = item?.status === 'published'
  const changed = JSON.stringify(form) !== JSON.stringify(saved)

  // Asked in the dialog rather than with window.confirm, which browsers can
  // suppress — see the note in app/admin/digest/page.tsx.
  const close = () => (changed && !leaving ? setLeaving(true) : onClose())

  const save = async (status: DigestCustomItem['status']) => {
    const { value, errors: found } = buildCustomItem(form, status, published ? item.published_at : null)
    setErrors(found)
    if (!value) return
    setSaving(true)
    try { await onSave(value) } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Something went wrong'])
      setSaving(false)
    }
  }

  const shortRun = !!form.starts_on && !!form.ends_on && form.ends_on >= form.starts_on && daysBetween(form.starts_on, form.ends_on) < 6
  const sendsAgain = published && !form.repeats && form.starts_on > saved.starts_on && form.starts_on > londonToday()
  const busy = saving || uploading

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent
        className="flex flex-col gap-0 p-0 w-[calc(100%-1.5rem)] max-w-[820px] max-h-[94dvh] rounded-2xl bg-white overflow-hidden"
        // A stray click must not throw away something half written.
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => { if ((e.target as HTMLElement).closest?.('[data-own-escape]')) e.preventDefault() }}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pl-5 sm:pl-7 pr-12 py-4 border-b border-[#eee]">
          <DialogTitle className="text-xl font-bold text-navy">{item ? 'Edit item' : 'New item'}</DialogTitle>
          <DialogDescription className="sr-only">Write an item for the round-up email and choose when it is sent.</DialogDescription>
          <div className="flex gap-1 bg-[#F5F5F7] rounded-lg p-1 ml-auto">
            {([['write', 'Write'], ['preview', 'Preview']] as const).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold ${view === key ? 'bg-white text-navy shadow-sm' : 'text-[#504F58]'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {view === 'preview' && (
          <iframe title="Item preview" sandbox="" srcDoc={customItemPreview({ title: form.title.trim() || 'Your heading', body: form.body }, SITE_URL)}
            className="w-full flex-1 min-h-[60dvh] border-0 bg-white" />
        )}

        {/* Kept in place while previewing, so the editor's undo history survives. */}
        <div hidden={view === 'preview'} className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
          <div>
            <label htmlFor="di-title" className={labelCls}>Heading</label>
            <input id="di-title" className={inputCls} maxLength={CUSTOM_TITLE_MAX} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. A message from the president" />
            <p className={hintCls}>If this is first in the round-up, it is also the subject line.</p>
          </div>

          <DigestItemEditor initial={saved.body} onChange={(body) => set({ body })} onBusy={setUploading} />

          <fieldset>
            <legend className={labelCls}>How often</legend>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {([
                [false, 'Once', 'Each member gets it in their next round-up, and not again'],
                [true, 'Every time', 'In every round-up while it runs. Good for a sponsor or a standing notice'],
              ] as const).map(([repeats, label, hint]) => (
                <label key={label} className={`flex gap-2.5 p-3 rounded-[10px] border-[1.5px] cursor-pointer ${form.repeats === repeats ? 'border-navy bg-[#F7F9FC]' : 'border-[#D1D1D6]'}`}>
                  <input type="radio" name="di-repeats" className="mt-0.5" checked={form.repeats === repeats} onChange={() => set({ repeats })} />
                  <span>
                    <span className="block text-sm font-semibold text-[#181820]">{label}</span>
                    <span className="block text-[12px] text-[#666]">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="di-start" className={labelCls}>First day</label>
                <input id="di-start" type="date" className={inputCls} value={form.starts_on} onChange={(e) => set({ starts_on: e.target.value })} />
              </div>
              <div>
                <label htmlFor="di-end" className={labelCls}>Last day <span className="font-normal text-[#777]">(optional)</span></label>
                <input id="di-end" type="date" min={form.starts_on || undefined} className={inputCls} value={form.ends_on} onChange={(e) => set({ ends_on: e.target.value })} />
              </div>
            </div>
            {shortRun ? (
              <p className="mt-2 text-[12px] text-[#8A6100] bg-[#FFFBEB] border border-[#F3E4BF] rounded-lg px-3 py-2">
                Round-ups go out a few at a time across the week, so members whose turn comes after {formatDay(form.ends_on)} won&rsquo;t
                get this. Allow at least a week to reach weekly readers.
              </p>
            ) : (
              <p className={hintCls}>
                {form.repeats
                  ? 'With no last day it runs until you take it down.'
                  : `With no last day it finishes by itself after ${FULL_RUN_DAYS / 7} weeks, when even monthly readers have had it.`}
              </p>
            )}
            {sendsAgain && <p className={hintCls}>Moving the first day later sends this again to members who have already had it.</p>}
          </div>
        </div>

        <div className="border-t border-[#eee] bg-[#fafafa] px-5 sm:px-7 py-4">
          {errors.length > 0 && (
            <div role="alert" className="mb-3 p-3 rounded-xl bg-red-50 text-red-700 text-[13px]">
              {errors.map((e) => <p key={e}>{e}</p>)}
            </div>
          )}
          {leaving ? (
            <div role="alert" className="flex flex-wrap items-center justify-end gap-2">
              <p className="mr-auto text-sm font-semibold text-[#181820]">Close without saving your changes?</p>
              <button type="button" onClick={() => setLeaving(false)} className={quietBtn}>Keep writing</button>
              <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold">Discard</button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => save('draft')} disabled={busy} className={quietBtn}>
                {published ? 'Take down to drafts' : 'Save draft'}
              </button>
              <button type="button" onClick={() => save('published')} disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-navy text-white text-sm font-semibold disabled:opacity-50">
                {saving ? <Loader size={15} className="animate-spin" /> : <Send size={15} />}
                {published ? 'Save changes' : 'Add to round-up'}
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
