'use client'

import { useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle, CalendarDays, CheckCircle, Download, Edit, ExternalLink, Loader, Lock, Plus, Save, Trash2, Upload, X,
} from 'lucide-react'
import { decodeCsv } from '@/lib/csv'
import { useSupabaseTable } from '@/lib/use-supabase-table'
import {
  CALENDAR_CATEGORIES, CALENDAR_CSV_TEMPLATE, parseCalendarCsv, validateCalendarDate,
  type CalendarCsvResult, type CalendarDate, type CalendarDateFields,
} from '@/lib/calendar-dates'

const MAX_CSV_BYTES = 2 * 1024 * 1024

const inputCls = 'w-full px-3.5 py-2.5 border-[1.5px] border-[#D1D1D6] rounded-[10px] text-sm text-black bg-white outline-none focus:border-navy'
const labelCls = 'block text-[13px] font-bold text-[#181820] mb-1.5'
const hintCls = 'text-[11px] text-[#777] mt-1'
const primaryBtn = 'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-navy text-navy-foreground rounded-xl text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed'
const secondaryBtn = 'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white text-navy border border-[#D1D1D6] rounded-xl text-sm font-semibold hover:bg-[#fafafa]'

const EMPTY_FORM: CalendarDateFields = {
  title: '', start_date: '', end_date: '', category: 'exam', description: '', url: '', is_members_only: false,
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong')

const formatDay = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const formatRange = (d: { start_date: string; end_date: string | null }) =>
  d.end_date && d.end_date !== d.start_date ? `${formatDay(d.start_date)} – ${formatDay(d.end_date)}` : formatDay(d.start_date)

/** Today in the admin's own time zone, as YYYY-MM-DD. */
const localToday = () => {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}

function CategoryBadge({ value }: { value: string }) {
  const c = CALENDAR_CATEGORIES.find((x) => x.value === value)
  return (
    <span
      className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
      style={{ background: c?.bg ?? '#F3F4F6', color: c?.fg ?? '#666' }}
    >
      {c?.label ?? value}
    </span>
  )
}

function Modal({ title, onClose, children, footer }: {
  title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-[2px] flex items-start justify-center pt-10 pb-4 overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-label={title} className="bg-white rounded-[20px] w-full max-w-[640px] mx-4 shadow-2xl">
        <div className="flex items-center justify-between px-5 sm:px-7 py-5 border-b border-[#eee]">
          <h2 className="text-[22px] font-bold text-navy">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="p-1 text-[#999] hover:text-[#181820]"><X size={20} /></button>
        </div>
        <div className="p-5 sm:px-7 sm:py-6 space-y-[18px]">{children}</div>
        <div className="flex justify-end gap-3 px-5 sm:px-7 py-[18px] border-t border-[#eee] bg-[#fafafa] rounded-b-[20px]">{footer}</div>
      </div>
    </div>
  )
}

export default function CalendarDatesAdmin() {
  const { data: dates, loading, error, create, createMany, update, remove } =
    useSupabaseTable<CalendarDate>('calendar_dates', 'start_date', false)

  const [editing, setEditing] = useState<CalendarDate | 'new' | null>(null)
  const [form, setForm] = useState<CalendarDateFields>(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)

  const [importOpen, setImportOpen] = useState(false)
  const [fileName, setFileName] = useState('')
  const [preview, setPreview] = useState<CalendarCsvResult | null>(null)
  const [importError, setImportError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [when, setWhen] = useState<'upcoming' | 'past' | 'all'>('upcoming')

  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null)
  const showToast = (msg: string, ok = true) => { setToast({ msg, ok }); setTimeout(() => setToast(null), 4000) }

  const filtered = useMemo(() => {
    const today = localToday()
    const q = search.trim().toLowerCase()
    return dates
      .filter((d) => {
        const past = (d.end_date || d.start_date) < today
        if (when !== 'all' && past !== (when === 'past')) return false
        if (category !== 'all' && d.category !== category) return false
        return !q || d.title.toLowerCase().includes(q)
      })
      .sort((a, b) => a.start_date.localeCompare(b.start_date) * (when === 'past' ? -1 : 1))
  }, [dates, search, category, when])

  /* ── Single date ── */
  const openNew = () => { setForm(EMPTY_FORM); setFormErrors([]); setEditing('new') }
  const openEdit = (d: CalendarDate) => {
    setForm({
      title: d.title, start_date: d.start_date, end_date: d.end_date || '', category: d.category,
      description: d.description || '', url: d.url || '', is_members_only: !!d.is_members_only,
    })
    setFormErrors([])
    setEditing(d)
  }

  const handleSave = async () => {
    if (!editing) return
    const { value, errors } = validateCalendarDate(form, editing === 'new' ? undefined : editing.category)
    setFormErrors(errors)
    if (!value) return
    setSaving(true)
    try {
      if (editing === 'new') await create(value)
      else await update(editing.id, value)
      showToast(editing === 'new' ? 'Date added to the calendar' : 'Date updated')
      setEditing(null)
    } catch (err) { setFormErrors([errorMessage(err)]) }
    setSaving(false)
  }

  const handleDelete = async (d: CalendarDate) => {
    if (!confirm(`Delete "${d.title}" from the calendar?`)) return
    setDeleting(d.id)
    try { await remove(d.id); showToast('Date deleted') } catch (err) { showToast(errorMessage(err), false) }
    setDeleting(null)
  }

  /* ── CSV import ── */
  const openImport = () => { setPreview(null); setImportError(''); setFileName(''); setImportOpen(true) }

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([CALENDAR_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'calendar-dates-template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPreview(null)
    setImportError('')
    setFileName(file.name)
    if (/\.(xlsx?|numbers)$/i.test(file.name)) {
      setImportError('That is a spreadsheet file. Save or export it as CSV first, then upload the CSV.')
      return
    }
    if (file.size > MAX_CSV_BYTES) { setImportError('The CSV must be under 2MB.'); return }
    try {
      setPreview(parseCalendarCsv(decodeCsv(await file.arrayBuffer()), dates))
    } catch (err) { setImportError(errorMessage(err)) }
  }

  const handleImport = async () => {
    if (!preview?.valid.length) return
    setSaving(true)
    setImportError('')
    try {
      const added = await createMany(preview.valid)
      showToast(`${plural(added.length, 'date')} added to the calendar`)
      setImportOpen(false)
    } catch (err) { setImportError(`Nothing was imported: ${errorMessage(err)}`) }
    setSaving(false)
  }

  const set = (patch: Partial<CalendarDateFields>) => setForm((f) => ({ ...f, ...patch }))
  const ready = !loading && !error
  const unlisted = !CALENDAR_CATEGORIES.some((c) => c.value === form.category)

  return (
    <div>
      {toast && (
        <div role="status" className={`fixed top-4 right-4 z-[200] px-5 py-3 rounded-xl text-white text-sm font-semibold shadow-lg ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[28px] font-bold text-navy">Calendar Dates</h1>
          <p className="text-sm text-[#504F58] mt-1">
            Exams, deadlines and external conferences. Published events appear on the calendar automatically.
          </p>
        </div>
        <div className="flex gap-2.5 shrink-0">
          <button onClick={openImport} disabled={!ready} className={`${secondaryBtn} disabled:opacity-50`}><Upload size={16} /> Upload CSV</button>
          <button onClick={openNew} disabled={!ready} className={primaryBtn}><Plus size={16} strokeWidth={2.5} /> Add Date</button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <input aria-label="Search dates" className={`${inputCls} sm:max-w-xs`} placeholder="Search dates..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Filter by category" className={`${inputCls} sm:w-44`} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All categories</option>
          {CALENDAR_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select aria-label="Filter by time" className={`${inputCls} sm:w-40`} value={when} onChange={(e) => setWhen(e.target.value as typeof when)}>
          <option value="upcoming">Upcoming</option>
          <option value="past">Past</option>
          <option value="all">All dates</option>
        </select>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center"><Loader className="animate-spin text-[#999]" size={28} /></div>
      ) : error ? (
        <div className="bg-white rounded-2xl border border-[#D1D1D6] py-16 px-5 text-center">
          <AlertCircle size={36} className="mx-auto mb-3 text-red-600" />
          <p className="font-semibold text-[#181820]">Could not load the calendar dates</p>
          <p className="text-[13px] text-[#504F58] mt-1">{error}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#D1D1D6] py-16 px-5 text-center">
          <CalendarDays size={36} className="mx-auto mb-3 text-[#D1D1D6]" />
          <p className="font-semibold text-[#181820]">No dates found</p>
          <p className="text-[13px] text-[#504F58] mt-1">
            {dates.length > 0 ? 'Try changing the search or filters.' : 'Add a date, or upload several from a CSV.'}
          </p>
        </div>
      ) : (
        <ul className="bg-white rounded-2xl border border-[#D1D1D6] divide-y divide-[#F1F1F3]">
          {filtered.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-4 py-3.5">
              <div className="flex-1 min-w-0 sm:grid sm:grid-cols-[210px_1fr_110px] sm:items-center sm:gap-4">
                <p className="text-[13px] text-[#504F58]">{formatRange(d)}</p>
                <div className="min-w-0 my-1 sm:my-0">
                  <p className="text-sm font-semibold text-[#181820] break-words">
                    {d.title}
                    {d.is_members_only && <Lock size={12} aria-label="Members only" className="inline ml-1.5 text-[#504F58]" />}
                    {d.url && (
                      <a href={d.url} target="_blank" rel="noopener noreferrer" aria-label={`Open link for ${d.title}`} className="inline-block ml-1.5 text-[#0078D4]">
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </p>
                  {d.description && <p className="text-xs text-[#504F58] truncate">{d.description}</p>}
                </div>
                <div><CategoryBadge value={d.category} /></div>
              </div>
              {/* Linked rows are rewritten from the notice, so changes belong there. */}
              {d.bulletin_post_id ? (
                <Link href="/admin/bulletin" className="text-xs font-semibold text-[#0078D4] shrink-0 w-16 text-right leading-tight">Bulletin Board</Link>
              ) : (
              <div className="flex gap-1 shrink-0">
                <button onClick={() => openEdit(d)} aria-label={`Edit ${d.title}`} className="p-1.5 text-[#504F58] hover:text-navy"><Edit size={16} /></button>
                <button onClick={() => handleDelete(d)} disabled={deleting === d.id} aria-label={`Delete ${d.title}`} className="p-1.5 text-[#999] hover:text-red-600">
                  {deleting === d.id ? <Loader className="animate-spin" size={16} /> : <Trash2 size={16} />}
                </button>
              </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* ── Add / edit one date ── */}
      {editing && (
        <Modal
          title={editing === 'new' ? 'Add Date' : 'Edit Date'}
          onClose={() => setEditing(null)}
          footer={<>
            <button onClick={() => setEditing(null)} className="px-4 text-sm font-semibold text-[#504F58]">Cancel</button>
            <button onClick={handleSave} disabled={saving} className={primaryBtn}>
              {saving ? <Loader className="animate-spin" size={15} /> : <Save size={15} />}
              {editing === 'new' ? 'Add Date' : 'Save Changes'}
            </button>
          </>}
        >
          {formErrors.length > 0 && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 text-red-700 text-[13px]">
              {formErrors.map((e) => <p key={e}>{e}</p>)}
            </div>
          )}
          <div>
            <label htmlFor="cd-title" className={labelCls}>Title *</label>
            <input id="cd-title" className={inputCls} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. FRCS Section 1" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="cd-start" className={labelCls}>Start date *</label>
              <input id="cd-start" type="date" className={inputCls} value={form.start_date} onChange={(e) => set({ start_date: e.target.value })} />
            </div>
            <div>
              <label htmlFor="cd-end" className={labelCls}>End date</label>
              <input id="cd-end" type="date" min={form.start_date || undefined} className={inputCls} value={form.end_date} onChange={(e) => set({ end_date: e.target.value })} />
              <p className={hintCls}>Leave blank for a single day</p>
            </div>
          </div>
          <div>
            <label htmlFor="cd-category" className={labelCls}>Category *</label>
            <select id="cd-category" className={inputCls} value={form.category} onChange={(e) => set({ category: e.target.value })}>
              {unlisted && <option value={form.category}>{form.category}</option>}
              {CALENDAR_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <p className={hintCls}>Sets the colour on the calendar</p>
          </div>
          <div>
            <label htmlFor="cd-url" className={labelCls}>Web link</label>
            <input id="cd-url" className={inputCls} value={form.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://..." />
          </div>
          <div>
            <label htmlFor="cd-description" className={labelCls}>Description</label>
            <textarea id="cd-description" rows={3} className={inputCls} value={form.description} onChange={(e) => set({ description: e.target.value })} />
            <p className={hintCls}>Stored for reference. The calendar does not currently display it.</p>
          </div>
          <label className="flex items-center gap-2.5 text-sm font-medium text-[#181820] cursor-pointer">
            <input type="checkbox" className="w-4 h-4" checked={form.is_members_only} onChange={(e) => set({ is_members_only: e.target.checked })} />
            Members only (hidden from the calendar unless logged in)
          </label>
        </Modal>
      )}

      {/* ── CSV import ── */}
      {importOpen && (
        <Modal
          title="Upload CSV"
          onClose={() => setImportOpen(false)}
          footer={<>
            <button onClick={() => setImportOpen(false)} className="px-4 text-sm font-semibold text-[#504F58]">Cancel</button>
            <button onClick={handleImport} disabled={saving || !preview?.valid.length} className={primaryBtn}>
              {saving ? <Loader className="animate-spin" size={15} /> : <Upload size={15} />}
              {preview?.valid.length ? `Import ${plural(preview.valid.length, 'date')}` : 'Import'}
            </button>
          </>}
        >
          <div className="text-[13px] text-[#504F58] space-y-2">
            <p>Fill in the template with one row per date, save it as CSV, then choose the file. You can check everything before it is added.</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><b>title</b>, <b>start_date</b> and <b>category</b> are required.</li>
              <li>Dates are day first: DD/MM/YYYY.</li>
              <li>category is one of {CALENDAR_CATEGORIES.map((c) => c.value).join(', ')}.</li>
              <li>is_members_only is yes or no.</li>
              <li>Rows with a title starting EXAMPLE are ignored.</li>
            </ul>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button onClick={downloadTemplate} className={secondaryBtn}><Download size={16} /> Download template</button>
            <button onClick={() => fileRef.current?.click()} disabled={saving} className={secondaryBtn}><Upload size={16} /> {fileName ? 'Choose another file' : 'Choose CSV file'}</button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
          </div>
          {fileName && <p className="text-[13px] font-semibold text-[#181820] break-all">{fileName}</p>}

          {importError && (
            <p role="alert" className="flex gap-2 p-3 rounded-xl bg-red-50 text-red-700 text-[13px]">
              <AlertCircle size={16} className="shrink-0 mt-px" /> {importError}
            </p>
          )}

          {preview && (
            <div className="space-y-3 text-[13px]">
              {preview.invalid.length > 0 && (
                <div className="p-3 rounded-xl bg-red-50 text-red-700">
                  <p className="font-bold">{plural(preview.invalid.length, 'row')} with problems, will not be imported</p>
                  <ul className="mt-1.5 space-y-1 max-h-40 overflow-y-auto">
                    {preview.invalid.map((r) => <li key={r.row}><b>Row {r.row}{r.title && ` (${r.title})`}:</b> {r.errors.join('; ')}</li>)}
                  </ul>
                </div>
              )}
              {preview.duplicates.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 text-amber-800">
                  <p className="font-bold">{plural(preview.duplicates.length, 'duplicate')} skipped (same title and start date)</p>
                  <ul className="mt-1.5 space-y-1 max-h-28 overflow-y-auto">
                    {preview.duplicates.map((r) => <li key={r.row}>Row {r.row}: {r.title}</li>)}
                  </ul>
                </div>
              )}
              {preview.valid.length > 0 ? (
                <div className="rounded-xl border border-[#D1D1D6] overflow-hidden">
                  <p className="flex items-center gap-2 px-3 py-2.5 bg-green-50 text-green-800 font-bold"><CheckCircle size={15} /> {plural(preview.valid.length, 'date')} ready to import</p>
                  <ul className="max-h-64 overflow-y-auto divide-y divide-[#F1F1F3]">
                    {preview.valid.map((d, i) => (
                      <li key={i} className="flex items-center gap-3 px-3 py-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-[#181820] break-words">{d.title}{d.is_members_only && <Lock size={11} aria-label="Members only" className="inline ml-1.5" />}</p>
                          <p className="text-xs text-[#504F58]">{formatRange(d)}</p>
                        </div>
                        <CategoryBadge value={d.category} />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-[#504F58]">There are no new dates to import in this file.</p>
              )}
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
