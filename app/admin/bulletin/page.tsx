'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertCircle, Archive, CalendarDays, Edit, Eye, Loader, Pin, Plus, Send, Trash2, X } from 'lucide-react'
import { ImageField } from '@/components/admin/image-field'
import { RichTextField } from '@/components/admin/rich-text-field'
import {
  BULLETIN_CATEGORIES, BULLETIN_CATEGORY_KEYS, EMPTY_BULLETIN_FORM, buildBulletinPayload, bulletinWhen, formatDay, londonToday, uniqueSlug,
  type BulletinCategory, type BulletinForm, type BulletinPost, type BulletinStatus,
} from '@/lib/bulletin'
import { useSupabaseTable } from '@/lib/use-supabase-table'

const inputCls = 'w-full px-3.5 py-2.5 border-[1.5px] border-[#D1D1D6] rounded-[10px] text-base sm:text-sm text-black bg-white outline-none focus:border-navy'
const labelCls = 'block text-[13px] font-bold text-[#181820] mb-1.5'
const hintCls = 'text-[11px] text-[#777] mt-1'
const primaryBtn = 'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-navy text-navy-foreground rounded-xl text-sm font-semibold disabled:opacity-50'
const secondaryBtn = 'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white text-navy border border-[#D1D1D6] rounded-xl text-sm font-semibold hover:bg-[#fafafa] disabled:opacity-50'
const iconBtn = 'p-1.5 text-[#504F58] hover:text-navy disabled:opacity-40'

type View = 'live' | 'draft' | 'down'

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong')

const viewOf = (p: BulletinPost, today: string): View =>
  p.status === 'draft' ? 'draft' : p.status === 'published' && p.expires_on >= today ? 'live' : 'down'

const toForm = (p: BulletinPost): BulletinForm => ({
  title: p.title, category: p.category, summary: p.summary || '', body: p.body_html || '', image_url: p.image_url || '',
  organisation: p.organisation || '', location: p.location || '', link_url: p.link_url || '',
  contact_name: p.contact_name || '', contact_email: p.contact_email || '',
  starts_on: p.starts_on || '', ends_on: p.ends_on || '', closes_on: p.closes_on || '',
  details: p.details || {}, is_pinned: p.is_pinned, show_on_calendar: p.show_on_calendar,
})

function Field({ id, label, hint, ...props }: { id: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className={labelCls}>{label}</label>
      <input id={id} className={inputCls} {...props} />
      {hint && <p className={hintCls}>{hint}</p>}
    </div>
  )
}

export default function BulletinAdmin() {
  const { data: posts, loading, error, create, update, remove } = useSupabaseTable<BulletinPost>('bulletin_posts')
  const [view, setView] = useState<View>('live')
  const [category, setCategory] = useState<BulletinCategory | 'all'>('all')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<BulletinPost | 'new' | null>(null)
  const [form, setForm] = useState<BulletinForm>(EMPTY_BULLETIN_FORM)
  const [formErrors, setFormErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null)
  const showToast = (msg: string, ok = true) => { setToast({ msg, ok }); setTimeout(() => setToast(null), 4000) }

  const today = londonToday()
  const count = (v: View) => posts.filter((p) => viewOf(p, today) === v).length
  const q = search.trim().toLowerCase()
  const filtered = posts.filter((p) =>
    viewOf(p, today) === view &&
    (category === 'all' || p.category === category) &&
    (!q || p.title.toLowerCase().includes(q) || p.organisation?.toLowerCase().includes(q)))

  const open = (p: BulletinPost | 'new') => {
    setForm(p === 'new' ? EMPTY_BULLETIN_FORM : toForm(p))
    setFormErrors([])
    setEditing(p)
  }
  const close = () => {
    const original = editing && editing !== 'new' ? toForm(editing) : EMPTY_BULLETIN_FORM
    if (JSON.stringify(form) !== JSON.stringify(original) && !confirm('Close without saving your changes?')) return
    setEditing(null)
  }

  const save = async (status: BulletinStatus) => {
    if (!editing) return
    const { payload, errors } = buildBulletinPayload(form, status)
    setFormErrors(errors)
    if (!payload) return
    setSaving(true)
    try {
      if (editing === 'new') await create({ ...payload, slug: uniqueSlug(form.title, posts.map((p) => p.slug)) })
      else await update(editing.id, payload)
      const wasLive = editing !== 'new' && viewOf(editing, today) === 'live'
      showToast(status !== 'published' ? 'Saved' : wasLive ? 'Changes saved' : 'Pinned to the board')
      setView(status === 'published' ? 'live' : status === 'draft' ? 'draft' : 'down')
      setEditing(null)
    } catch (err) { setFormErrors([errorMessage(err)]) }
    setSaving(false)
  }

  const act = async (p: BulletinPost, run: () => Promise<unknown>, done: string) => {
    setBusy(p.id)
    try { await run(); showToast(done) } catch (err) { showToast(errorMessage(err), false) }
    setBusy(null)
  }
  const takeDown = (p: BulletinPost) => {
    if (confirm(`Take "${p.title}" off the board?`)) act(p, () => update(p.id, { status: 'archived' }), 'Taken off the board')
  }
  const handleDelete = (p: BulletinPost) => {
    if (confirm(`Permanently delete "${p.title}"?`)) act(p, () => remove(p.id), 'Notice deleted')
  }

  const set = (patch: Partial<BulletinForm>) => setForm((f) => ({ ...f, ...patch }))
  const text = (key: 'title' | 'organisation' | 'location' | 'link_url' | 'contact_name' | 'contact_email' | 'starts_on' | 'ends_on' | 'closes_on') =>
    ({ id: `bb-${key}`, value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value }) })
  const config = BULLETIN_CATEGORIES[form.category]
  const isEvent = form.category === 'event'
  const isPublished = editing !== 'new' && editing?.status === 'published'
  const missingTable = error && /could not find the table|does not exist/i.test(error)

  return (
    <div>
      {toast && (
        <div role="status" className={`fixed top-4 right-4 z-[200] px-5 py-3 rounded-xl text-white text-sm font-semibold shadow-lg ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>{toast.msg}</div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[28px] font-bold text-navy">Bulletin Board</h1>
          <p className="text-sm text-[#504F58] mt-1">
            Notices for members, also included in the round-up email. <Link href="/members/bulletin" className="font-semibold text-navy underline">View the board</Link>
          </p>
        </div>
        <button onClick={() => open('new')} disabled={loading || !!error} className={`${primaryBtn} shrink-0`}><Plus size={16} strokeWidth={2.5} /> New Notice</button>
      </div>

      <div className="flex flex-col lg:flex-row gap-3 mb-5">
        <div className="flex p-1 bg-white border border-[#D1D1D6] rounded-[10px]" role="group" aria-label="Show">
          {([['live', 'On the board'], ['draft', 'Drafts'], ['down', 'Taken down']] as const).map(([v, label]) => (
            <button key={v} onClick={() => setView(v)} aria-pressed={view === v} className={`flex-1 px-3 py-1.5 rounded-md text-[13px] font-semibold whitespace-nowrap ${view === v ? 'bg-navy text-white' : 'text-[#504F58]'}`}>
              {label} ({count(v)})
            </button>
          ))}
        </div>
        <select aria-label="Filter by category" className={`${inputCls} lg:w-48`} value={category} onChange={(e) => setCategory(e.target.value as typeof category)}>
          <option value="all">All categories</option>
          {BULLETIN_CATEGORY_KEYS.map((k) => <option key={k} value={k}>{BULLETIN_CATEGORIES[k].plural}</option>)}
        </select>
        <input aria-label="Search notices" className={`${inputCls} lg:max-w-xs`} placeholder="Search notices..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <div className="py-20 flex justify-center"><Loader className="animate-spin text-[#999]" size={28} /></div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-[#D1D1D6] py-16 px-5 text-center">
          <AlertCircle size={36} className="mx-auto mb-3 text-red-600" />
          <p className="font-semibold text-[#181820]">Could not load the notices</p>
          <p className="text-[13px] text-[#504F58] mt-1">
            {missingTable ? 'The bulletin board has not been set up yet. Run supabase/create-bulletin-board.sql in the Supabase SQL editor, then reload this page.' : error}
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D1D1D6] py-16 px-5 text-center">
          <Pin size={36} className="mx-auto mb-3 text-[#D1D1D6]" />
          <p className="font-semibold text-[#181820]">No notices here</p>
        </div>
      ) : (
        <ul className="bg-white rounded-2xl border border-[#D1D1D6] divide-y divide-[#F1F1F3]">
          {filtered.map((p) => {
            const c = BULLETIN_CATEGORIES[p.category]
            return (
              <li key={p.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#181820] break-words">
                    {p.title}
                    {p.is_pinned && <Pin size={13} aria-label="Featured" className="inline ml-1.5 text-gold" />}
                    {p.show_on_calendar && <CalendarDays size={13} aria-label="On the events calendar" className="inline ml-1.5 text-[#504F58]" />}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-xs text-[#504F58]">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold" style={{ background: c.paper, color: c.ink }}>{c.label}</span>
                    {bulletinWhen(p) && <span>{bulletinWhen(p)}</span>}
                    {view === 'live' && <span>Comes down after {formatDay(p.expires_on)}</span>}
                    {view === 'down' && <span>{p.status === 'archived' ? 'Taken down' : 'Expired'}</span>}
                  </div>
                </div>
                <div className="flex shrink-0">
                  {busy === p.id ? <Loader className="animate-spin m-1.5" size={16} /> : (
                    <>
                      <Link href={`/members/bulletin/${p.slug}`} aria-label={`View ${p.title}`} className={iconBtn}><Eye size={16} /></Link>
                      <button onClick={() => open(p)} aria-label={`Edit ${p.title}`} className={iconBtn}><Edit size={16} /></button>
                      {view === 'live'
                        ? <button onClick={() => takeDown(p)} aria-label={`Take down ${p.title}`} title="Take down" className={iconBtn}><Archive size={16} /></button>
                        : <button onClick={() => handleDelete(p)} aria-label={`Delete ${p.title}`} className={`${iconBtn} hover:!text-red-600`}><Trash2 size={16} /></button>}
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-[2px] flex items-start justify-center py-4 sm:py-10 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-label={editing === 'new' ? 'New Notice' : 'Edit Notice'} className="bg-white rounded-[20px] w-full max-w-[720px] mx-3 shadow-2xl">
            <div className="flex items-center justify-between px-5 sm:px-7 py-5 border-b border-[#eee]">
              <h2 className="text-[22px] font-bold text-navy">{editing === 'new' ? 'New Notice' : 'Edit Notice'}</h2>
              <button onClick={close} aria-label="Close" className="p-1 text-[#999] hover:text-[#181820]"><X size={20} /></button>
            </div>

            <div className="p-5 sm:px-7 sm:py-6 space-y-[18px]">
              <div>
                <p className={labelCls}>Category *</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {BULLETIN_CATEGORY_KEYS.map((k) => {
                    const c = BULLETIN_CATEGORIES[k]
                    return (
                      <button key={k} type="button" aria-pressed={form.category === k} onClick={() => set({ category: k })}
                        className={`py-2.5 rounded-[10px] text-[13px] font-semibold border-2 ${form.category === k ? 'border-navy' : 'border-transparent opacity-70'}`}
                        style={{ background: c.paper, color: c.ink }}>{c.label}</button>
                    )
                  })}
                </div>
                <p className={hintCls}>{config.hint}</p>
              </div>

              <Field label="Title *" {...text('title')} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {isEvent && <Field label="Start date *" type="date" {...text('starts_on')} />}
                {isEvent && <Field label="End date" type="date" min={form.starts_on || undefined} hint="Leave blank for a single day" {...text('ends_on')} />}
                <Field label={config.closesLabel} type="date" {...text('closes_on')}
                  hint={isEvent ? 'The notice stays up until the event has finished' : 'Comes down after this date, or after 60 days if blank'} />
                <Field label={config.organisationLabel} {...text('organisation')} />
                {config.hasLocation && <Field label="Location" {...text('location')} />}
                {config.details.map((d) => (
                  <Field key={d.key} id={`bb-${d.key}`} label={d.label} placeholder={d.placeholder}
                    value={form.details[d.key] || ''} onChange={(e) => set({ details: { ...form.details, [d.key]: e.target.value } })} />
                ))}
              </div>

              <div>
                <label htmlFor="bb-summary" className={labelCls}>Card summary</label>
                <textarea id="bb-summary" rows={2} maxLength={200} className={inputCls} value={form.summary} onChange={(e) => set({ summary: e.target.value })} />
                <p className={hintCls}>One or two lines for the board and the email. Leave blank to use the start of the description.</p>
              </div>

              <RichTextField label="Description" value={form.body} onChange={(body) => set({ body })} uploadFolder="bulletin" />

              <Field label="Web link" placeholder="https://..." {...text('link_url')} hint={`Shown as a "${config.action}" button`} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Field label="Contact name" {...text('contact_name')} />
                <Field label="Contact email" type="email" {...text('contact_email')} />
              </div>

              <ImageField label="Image (optional)" value={form.image_url} onChange={(image_url) => set({ image_url })} folder="bulletin" table="bulletin_posts" column="image_url" />

              <div className="space-y-2.5 text-sm font-medium text-[#181820]">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 mt-0.5" checked={form.is_pinned} onChange={(e) => set({ is_pinned: e.target.checked })} />
                  Feature at the top of the board
                </label>
                {isEvent && (
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input type="checkbox" className="w-4 h-4 mt-0.5" checked={form.show_on_calendar} onChange={(e) => set({ show_on_calendar: e.target.checked })} />
                    <span>Also show on the events calendar
                      <span className="block text-[11px] font-normal text-[#777]">The calendar is public. Only the title, dates and web link appear there.</span>
                    </span>
                  </label>
                )}
              </div>

              {formErrors.length > 0 && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 text-[13px]">{formErrors.map((e) => <p key={e}>{e}</p>)}</div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-3 px-5 sm:px-7 py-[18px] border-t border-[#eee] bg-[#fafafa] rounded-b-[20px]">
              <button onClick={close} className="px-4 text-sm font-semibold text-[#504F58]">Cancel</button>
              {!isPublished && <button onClick={() => save('draft')} disabled={saving} className={secondaryBtn}>Save draft</button>}
              <button onClick={() => save('published')} disabled={saving} className={primaryBtn}>
                {saving ? <Loader className="animate-spin" size={15} /> : <Send size={15} />} {isPublished ? 'Save changes' : 'Pin to board'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
