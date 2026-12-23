'use client'

import { useState } from 'react'
import { AlertCircle, Edit, Loader, Megaphone, Plus, Save, Trash2, X } from 'lucide-react'
import BannerStrip from '@/components/members/BannerStrip'
import { Switch } from '@/components/ui/switch'
import { londonToday } from '@/lib/bulletin'
import { useSupabaseTable } from '@/lib/use-supabase-table'
import {
  BANNER_CATEGORIES, BANNER_LIMITS, DEFAULT_LINK_LABEL, bannerState, validateBanner,
  type BannerState, type MemberBanner, type MemberBannerFields,
} from '@/lib/member-banners'

const inputCls = 'w-full px-3.5 py-2.5 border-[1.5px] border-[#D1D1D6] rounded-[10px] text-sm text-black bg-white outline-none focus:border-navy'
const labelCls = 'block text-[13px] font-bold text-[#181820] mb-1.5'
const hintCls = 'text-[11px] text-[#777] mt-1'
const primaryBtn = 'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-navy text-navy-foreground rounded-xl text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed'

const STATES: Record<BannerState, { label: string; cls: string }> = {
  live: { label: 'Live', cls: 'bg-green-50 text-green-800' },
  scheduled: { label: 'Scheduled', cls: 'bg-blue-50 text-blue-700' },
  off: { label: 'Off', cls: 'bg-[#F1F1F3] text-[#504F58]' },
  ended: { label: 'Ended', cls: 'bg-[#F1F1F3] text-[#504F58]' },
}

const emptyForm = (): MemberBannerFields => ({
  category: 'feature', title: '', message: '', link_url: '', link_label: '',
  is_active: true, starts_on: londonToday(), ends_on: '',
})

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong')

const formatDay = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export default function BannersAdmin() {
  const { data: banners, loading, error, create, update, remove } =
    useSupabaseTable<MemberBanner>('member_banners', 'starts_on', false)

  const [editing, setEditing] = useState<MemberBanner | 'new' | null>(null)
  const [form, setForm] = useState<MemberBannerFields>(emptyForm)
  const [formErrors, setFormErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null)
  const showToast = (msg: string, ok = true) => { setToast({ msg, ok }); setTimeout(() => setToast(null), 4000) }

  const set = (patch: Partial<MemberBannerFields>) => setForm((f) => ({ ...f, ...patch }))

  const openNew = () => { setForm(emptyForm()); setFormErrors([]); setEditing('new') }
  const openEdit = (b: MemberBanner) => {
    setForm({
      category: b.category, title: b.title, message: b.message || '', link_url: b.link_url || '',
      link_label: b.link_label || '', is_active: b.is_active, starts_on: b.starts_on, ends_on: b.ends_on || '',
    })
    setFormErrors([])
    setEditing(b)
  }

  const handleSave = async () => {
    if (!editing) return
    const { value, errors } = validateBanner(form)
    setFormErrors(errors)
    if (!value) return
    setSaving(true)
    try {
      if (editing === 'new') await create(value)
      else await update(editing.id, value)
      showToast(editing === 'new' ? 'Banner added' : 'Banner updated')
      setEditing(null)
    } catch (err) { setFormErrors([errorMessage(err)]) }
    setSaving(false)
  }

  const handleToggle = async (b: MemberBanner, is_active: boolean) => {
    setBusy(b.id)
    try { await update(b.id, { is_active }) } catch (err) { showToast(errorMessage(err), false) }
    setBusy(null)
  }

  const handleDelete = async (b: MemberBanner) => {
    if (!confirm(`Delete the banner "${b.title}"?`)) return
    setBusy(b.id)
    try { await remove(b.id); showToast('Banner deleted') } catch (err) { showToast(errorMessage(err), false) }
    setBusy(null)
  }

  return (
    <div>
      {toast && (
        <div role="status" className={`fixed top-4 right-4 z-[200] px-5 py-3 rounded-xl text-white text-sm font-semibold shadow-lg ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[28px] font-bold text-navy">News Banner</h1>
          <p className="text-sm text-[#504F58] mt-1">
            Promote new features, news and courses at the top of the members’ area.
          </p>
        </div>
        <button onClick={openNew} disabled={loading || !!error} className={`${primaryBtn} shrink-0`}>
          <Plus size={16} strokeWidth={2.5} /> New Banner
        </button>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center"><Loader className="animate-spin text-[#999]" size={28} /></div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-[#D1D1D6] py-16 px-5 text-center">
          <AlertCircle size={36} className="mx-auto mb-3 text-red-600" />
          <p className="font-semibold text-[#181820]">Could not load the banners</p>
          <p className="text-[13px] text-[#504F58] mt-1">{error}</p>
        </div>
      ) : banners.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D1D1D6] py-16 px-5 text-center">
          <Megaphone size={36} className="mx-auto mb-3 text-[#D1D1D6]" />
          <p className="font-semibold text-[#181820]">No banners yet</p>
          <p className="text-[13px] text-[#504F58] mt-1">Add one and it will appear at the top of every members’ page.</p>
        </div>
      ) : (
        <ul className="bg-white rounded-2xl border border-[#D1D1D6] divide-y divide-[#F1F1F3]">
          {banners.map((b) => {
            const state = bannerState(b)
            return (
              <li key={b.id} className="flex items-center gap-3 px-4 py-3.5">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#181820] break-words">{b.title}</p>
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs text-[#504F58]">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${STATES[state].cls}`}>{STATES[state].label}</span>
                    <span>{BANNER_CATEGORIES.find((c) => c.value === b.category)?.label}</span>
                    <span>{b.ends_on ? `${formatDay(b.starts_on)} – ${formatDay(b.ends_on)}` : `From ${formatDay(b.starts_on)}`}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {state !== 'ended' && (
                    <Switch className="mr-1" checked={b.is_active} disabled={busy === b.id} onCheckedChange={(on) => handleToggle(b, on)} aria-label={`Show ${b.title}`} />
                  )}
                  <button onClick={() => openEdit(b)} aria-label={`Edit ${b.title}`} className="p-1.5 text-[#504F58] hover:text-navy"><Edit size={16} /></button>
                  <button onClick={() => handleDelete(b)} disabled={busy === b.id} aria-label={`Delete ${b.title}`} className="p-1.5 text-[#999] hover:text-red-600"><Trash2 size={16} /></button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {editing && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-[2px] flex items-start justify-center pt-10 pb-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-labelledby="mb-heading" className="bg-white rounded-[20px] w-full max-w-[640px] mx-4 shadow-2xl">
            <div className="flex items-center justify-between px-5 sm:px-7 py-5 border-b border-[#eee]">
              <h2 id="mb-heading" className="text-[22px] font-bold text-navy">{editing === 'new' ? 'New Banner' : 'Edit Banner'}</h2>
              <button onClick={() => setEditing(null)} aria-label="Close" className="p-1 text-[#999] hover:text-[#181820]"><X size={20} /></button>
            </div>

            <div className="p-5 sm:px-7 sm:py-6 space-y-[18px]">
              {formErrors.length > 0 && (
                <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 text-[13px]">
                  {formErrors.map((e) => <p key={e}>{e}</p>)}
                </div>
              )}
              <div>
                <p className={labelCls}>Preview</p>
                {/* inert: following the link would lose the unsaved form. */}
                <div inert className="rounded-xl overflow-hidden">
                  <BannerStrip banner={{ ...form, title: form.title || 'Your headline', link_url: form.link_url.trim() && '/' }} />
                </div>
              </div>
              <div>
                <label htmlFor="mb-category" className={labelCls}>Label</label>
                <select id="mb-category" className={inputCls} value={form.category} onChange={(e) => set({ category: e.target.value })}>
                  {BANNER_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="mb-title" className={labelCls}>Headline *</label>
                <input id="mb-title" className={inputCls} maxLength={BANNER_LIMITS.title} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. The bulletin board is here." />
              </div>
              <div>
                <label htmlFor="mb-message" className={labelCls}>Detail</label>
                <textarea id="mb-message" rows={2} className={inputCls} maxLength={BANNER_LIMITS.message} value={form.message} onChange={(e) => set({ message: e.target.value })} />
                <p className={hintCls}>{form.message.length}/{BANNER_LIMITS.message} characters</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="mb-link" className={labelCls}>Link</label>
                  <input id="mb-link" className={inputCls} value={form.link_url} onChange={(e) => set({ link_url: e.target.value })} placeholder="/members/videos or https://..." />
                </div>
                <div>
                  <label htmlFor="mb-link-label" className={labelCls}>Link text</label>
                  <input id="mb-link-label" className={inputCls} maxLength={BANNER_LIMITS.link_label} value={form.link_label} onChange={(e) => set({ link_label: e.target.value })} placeholder={DEFAULT_LINK_LABEL} />
                </div>
                <div>
                  <label htmlFor="mb-start" className={labelCls}>First day *</label>
                  <input id="mb-start" type="date" className={inputCls} value={form.starts_on} onChange={(e) => set({ starts_on: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="mb-end" className={labelCls}>Last day</label>
                  <input id="mb-end" type="date" min={form.starts_on || undefined} className={inputCls} value={form.ends_on} onChange={(e) => set({ ends_on: e.target.value })} />
                  <p className={hintCls}>Leave blank to show it until switched off</p>
                </div>
              </div>
              <label className="flex items-center gap-2.5 text-sm font-medium text-[#181820] cursor-pointer">
                <input type="checkbox" className="w-4 h-4" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
                Switched on
              </label>
            </div>

            <div className="flex justify-end gap-3 px-5 sm:px-7 py-[18px] border-t border-[#eee] bg-[#fafafa] rounded-b-[20px]">
              <button onClick={() => setEditing(null)} className="px-4 text-sm font-semibold text-[#504F58]">Cancel</button>
              <button onClick={handleSave} disabled={saving} className={primaryBtn}>
                {saving ? <Loader className="animate-spin" size={15} /> : <Save size={15} />}
                {editing === 'new' ? 'Add Banner' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
