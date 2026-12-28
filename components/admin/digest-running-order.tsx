'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle, ArrowDown, ArrowUp, Calendar, ChevronDown, Edit, ListOrdered, Loader, Newspaper, PenLine, Pin, Plus,
  Trash2, Video,
} from 'lucide-react'
import DigestItemDialog from '@/components/admin/digest-item-dialog'
import DigestSectionPanel, { SECTIONS, type OrderItem, type SectionConfig } from '@/components/admin/digest-section-panel'
import { createClient } from '@/lib/supabase/client'
import { formatDay, londonToday } from '@/lib/bulletin'
import {
  CUSTOM_ITEM_COLUMNS, customItemLastDay, customItemState, resolveLayout,
  type CustomItemState, type DigestCustomItem, type DigestSectionKey,
} from '@/lib/emails/digest-custom'

// The running order of the round-up email: the built-in sections and the
// admin team's own items, in one list that can be put in any order.
//
// Each built-in section opens to show its curation, which has two halves: the
// items an admin chose (ordered, always sent) and an auto-fill switch
// controlling whether the remaining slots top up by date. Choosing nothing and
// leaving auto-fill on is the default.
//
// Chosen items are ordered by a sort key (`digest_rank`) rather than a
// hand-built issue, because the digest is personalised: two members opening the
// same send can receive different subsets, and one global order applies to both.

const DAY_MS = 24 * 60 * 60 * 1000

type AutofillState = Record<DigestSectionKey, boolean>

const SECTION_ICONS: Record<DigestSectionKey, typeof Calendar> = {
  events: Calendar, posts: Newspaper, bulletin: Pin, videos: Video,
}

const STATES: Record<CustomItemState, { label: string; cls: string }> = {
  live: { label: 'Live', cls: 'bg-green-50 text-green-800' },
  scheduled: { label: 'Scheduled', cls: 'bg-blue-50 text-blue-700' },
  draft: { label: 'Draft', cls: 'bg-[#F1F1F3] text-[#504F58]' },
  ended: { label: 'Finished', cls: 'bg-[#F1F1F3] text-[#504F58]' },
}

/** A table or column that the latest migration adds and this database lacks. */
function isNotSetUp(error: { code?: string } | null): boolean {
  return !!error?.code && ['PGRST205', '42P01', '42703'].includes(error.code)
}

export default function DigestRunningOrder({ onChange }: {
  /** Something that affects the email has been saved. */
  onChange: () => void
}) {
  const supabase = createClient()
  const [sections, setSections] = useState<Record<DigestSectionKey, OrderItem[]>>({ events: [], posts: [], videos: [], bulletin: [] })
  const [autofill, setAutofill] = useState<AutofillState>({ events: true, posts: true, videos: true, bulletin: true })
  const [search, setSearch] = useState<Record<DigestSectionKey, string>>({ events: '', posts: '', videos: '', bulletin: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notSetUp, setNotSetUp] = useState(false)
  const [customItems, setCustomItems] = useState<DigestCustomItem[]>([])
  const [layout, setLayout] = useState<string[]>([])
  const [open, setOpen] = useState<DigestSectionKey | null>(null)
  const [editing, setEditing] = useState<DigestCustomItem | 'new' | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  const load = useCallback(async () => {
    const now = new Date()
    const lookback = new Date(now.getTime() - 60 * DAY_MS).toISOString()
    const horizon = new Date(now.getTime() + 105 * DAY_MS).toISOString()

    // Chosen rows are fetched regardless of the date window, matching the
    // sender — otherwise an older featured video would vanish from this list
    // while still going out in the email.
    const [events, posts, videos, bulletin, custom, settings] = await Promise.all([
      supabase
        .from('events')
        .select('id, title, starts_at, digest_rank')
        .eq('status', 'published')
        .gte('starts_at', now.toISOString())
        .or(`starts_at.lte.${horizon},digest_rank.not.is.null`)
        .order('digest_rank', { ascending: true, nullsFirst: false })
        .order('starts_at', { ascending: true })
        .limit(40),
      supabase
        .from('posts')
        .select('id, title, published_at, digest_rank')
        .eq('status', 'published')
        .lte('published_at', now.toISOString())
        .or(`published_at.gte.${lookback},digest_rank.not.is.null`)
        .order('digest_rank', { ascending: true, nullsFirst: false })
        .order('published_at', { ascending: false })
        .limit(40),
      supabase
        .from('videos')
        .select('id, title, published_at, digest_rank')
        .eq('status', 'published')
        .lte('published_at', now.toISOString())
        .or(`published_at.gte.${lookback},digest_rank.not.is.null`)
        .order('digest_rank', { ascending: true, nullsFirst: false })
        .order('published_at', { ascending: false })
        .limit(40),
      supabase
        .from('bulletin_posts')
        .select('id, title, published_at, digest_rank')
        .eq('status', 'published')
        .gte('expires_on', londonToday(now))
        .or(`published_at.gte.${lookback},digest_rank.not.is.null`)
        .order('digest_rank', { ascending: true, nullsFirst: false })
        .order('published_at', { ascending: false })
        .limit(40),
      supabase.from('digest_custom_items').select(CUSTOM_ITEM_COLUMNS).order('published_at', { ascending: false }),
      supabase.from('digest_settings').select('events_autofill, posts_autofill, videos_autofill, bulletin_autofill, layout').maybeSingle(),
    ])

    const firstError = events.error || posts.error || videos.error || bulletin.error
    if (firstError) setError(`Could not load the running order: ${firstError.message}`)

    const shape = (rows: Array<Record<string, unknown>> | null, dateField: string): OrderItem[] =>
      (rows || []).map((r) => ({
        id: String(r.id),
        title: String(r.title),
        date: (r[dateField] as string | null) ?? null,
        digest_rank: (r.digest_rank as number | null) ?? null,
      }))

    setSections({
      events: shape(events.data, 'starts_at'),
      posts: shape(posts.data, 'published_at'),
      videos: shape(videos.data, 'published_at'),
      bulletin: shape(bulletin.data, 'published_at'),
    })

    setCustomItems((custom.data || []) as DigestCustomItem[])
    if (settings.data) {
      setAutofill({
        events: settings.data.events_autofill,
        posts: settings.data.posts_autofill,
        videos: settings.data.videos_autofill,
        bulletin: settings.data.bulletin_autofill,
      })
      setLayout(settings.data.layout)
    }

    // Say plainly that the migration hasn't been run, rather than letting the
    // first save fail mysteriously.
    const setupError = custom.error || settings.error
    setNotSetUp(isNotSetUp(setupError))
    if (setupError && !isNotSetUp(setupError)) setError(`Could not load the running order: ${setupError.message}`)
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { load() }, [load])

  /** Search the whole table, not just the rows already loaded. */
  const runSearch = async (config: SectionConfig, query: string) => {
    setSearch((prev) => ({ ...prev, [config.key]: query }))
    if (query.trim().length < 2) return

    let request = supabase
      .from(config.table)
      .select(`id, title, ${config.dateField}, digest_rank`)
      .eq('status', 'published')
      .ilike('title', `%${query.trim()}%`)
    // The sender leaves expired notices out, so don't offer them here.
    if (config.key === 'bulletin') request = request.gte('expires_on', londonToday())

    const { data, error: searchError } = await request
      .order(config.dateField, { ascending: false })
      .limit(20)

    if (searchError) {
      setError(`Search failed: ${searchError.message}`)
      return
    }

    // The date column is picked per section, so the select string can't be a
    // literal and Supabase's type-level parser can't read it — hence the cast.
    const rows = (data ?? []) as unknown as Array<Record<string, unknown>>

    // Merge results in without dropping anything already chosen.
    setSections((prev) => {
      const existing = new Map(prev[config.key].map((i) => [i.id, i]))
      for (const row of rows) {
        const id = String(row.id)
        if (!existing.has(id)) {
          existing.set(id, {
            id,
            title: String(row.title),
            date: (row[config.dateField] as string | null) ?? null,
            digest_rank: (row.digest_rank as number | null) ?? null,
          })
        }
      }
      return { ...prev, [config.key]: [...existing.values()] }
    })
  }

  /** Rewrite a section's chosen order as a dense 1..n sequence. */
  const persistOrder = async (config: SectionConfig, chosenIds: string[], removedId?: string) => {
    setSaving(true)
    setError(null)

    const writes = chosenIds.map((id, index) =>
      supabase.from(config.table).update({ digest_rank: index + 1 }).eq('id', id)
    )
    if (removedId) {
      writes.push(supabase.from(config.table).update({ digest_rank: null }).eq('id', removedId))
    }

    const results = await Promise.all(writes)
    const failed = results.find((r) => r.error)
    setSaving(false)

    if (failed?.error) {
      setError(`Could not save: ${failed.error.message}`)
      load()
    } else {
      onChange()
    }
  }

  const apply = (config: SectionConfig, chosenIds: string[], removedId?: string) => {
    setSections((prev) => ({
      ...prev,
      [config.key]: prev[config.key].map((item) => {
        if (item.id === removedId) return { ...item, digest_rank: null }
        const index = chosenIds.indexOf(item.id)
        return index === -1 ? item : { ...item, digest_rank: index + 1 }
      }),
    }))
    persistOrder(config, chosenIds, removedId)
  }

  const chosenOf = (key: DigestSectionKey) =>
    sections[key]
      .filter((i) => i.digest_rank != null)
      .sort((a, b) => (a.digest_rank as number) - (b.digest_rank as number))

  const availableOf = (key: DigestSectionKey) => {
    const query = search[key].trim().toLowerCase()
    return sections[key]
      .filter((i) => i.digest_rank == null)
      .filter((i) => !query || i.title.toLowerCase().includes(query))
  }

  const handleAdd = (config: SectionConfig, id: string) =>
    apply(config, [...chosenOf(config.key).map((i) => i.id), id])

  const handleRemove = (config: SectionConfig, id: string) =>
    apply(config, chosenOf(config.key).map((i) => i.id).filter((chosenId) => chosenId !== id), id)

  const handleMove = (config: SectionConfig, id: string, direction: -1 | 1) => {
    const ids = chosenOf(config.key).map((i) => i.id)
    const from = ids.indexOf(id)
    const to = from + direction
    if (from === -1 || to < 0 || to >= ids.length) return
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    apply(config, ids)
  }

  const handleAutofill = async (config: SectionConfig, enabled: boolean) => {
    const previous = autofill[config.key]
    setAutofill((prev) => ({ ...prev, [config.key]: enabled }))
    setSaving(true)
    setError(null)

    const { error: updateError } = await supabase
      .from('digest_settings')
      .update({ [config.autofillColumn]: enabled })
      .eq('id', true)

    setSaving(false)
    if (!updateError) return onChange()

    // Put the switch back where it was: left flipped, it would claim a section
    // is curated when it is still filling itself, which is worse than the error.
    setAutofill((prev) => ({ ...prev, [config.key]: previous }))
    setError(`Could not save: ${updateError.message}`)
  }

  /* ── Order of the whole email ── */

  const stateOf = (item: DigestCustomItem) => customItemState(item)
  const active = customItems.filter((item) => ['live', 'scheduled'].includes(stateOf(item)))
  const inactive = customItems.filter((item) => !active.includes(item))
  const order = resolveLayout(layout, active.map((item) => item.id))

  // Saved one after another, so that pressing an arrow several times quickly
  // can't leave an earlier order as the one that lands last.
  const layoutSaves = useRef<Promise<unknown>>(Promise.resolve())

  const handleReorder = (key: string, direction: -1 | 1) => {
    const next = [...order]
    const from = next.indexOf(key)
    const to = from + direction
    if (to < 0 || to >= next.length) return
    ;[next[from], next[to]] = [next[to], next[from]]
    setLayout(next)
    setError(null)

    layoutSaves.current = layoutSaves.current.then(async () => {
      const { error: updateError } = await supabase.from('digest_settings').update({ layout: next }).eq('id', true)
      if (!updateError) return onChange()
      setError(`Could not save the order: ${updateError.message}`)
      load()
    })
  }

  /* ── Custom items ── */

  const handleSaveItem = async (value: Omit<DigestCustomItem, 'id' | 'published_at'>) => {
    const table = supabase.from('digest_custom_items')
    const request = editing === 'new' || !editing ? table.insert(value) : table.update(value).eq('id', editing.id)
    const { data, error: saveError } = await request.select(CUSTOM_ITEM_COLUMNS).single()
    if (saveError) throw new Error(`Could not save: ${saveError.message}`)

    const row = data as DigestCustomItem
    setCustomItems((prev) => (prev.some((item) => item.id === row.id)
      ? prev.map((item) => (item.id === row.id ? row : item))
      : [row, ...prev]))
    setEditing(null)
    onChange()
  }

  const handleDeleteItem = async (id: string) => {
    setSaving(true)
    setError(null)
    const { error: deleteError } = await supabase.from('digest_custom_items').delete().eq('id', id)
    setSaving(false)
    setDeleting(null)
    if (deleteError) return setError(`Could not delete: ${deleteError.message}`)
    setCustomItems((prev) => prev.filter((item) => item.id !== id))
    onChange()
  }

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E4E4E8] p-5 flex justify-center">
        <Loader className="animate-spin" size={22} color="#D1D1D6" />
      </div>
    )
  }

  const sectionSummary = (key: DigestSectionKey) => {
    const chosen = chosenOf(key).length
    if (chosen === 0) return autofill[key] ? 'Fills automatically' : 'Left out'
    return autofill[key] ? `${chosen} chosen, then automatic` : `Only the ${chosen} chosen`
  }

  const arrows = (key: string, label: string) => {
    const index = order.indexOf(key)
    return (
      <div className="flex shrink-0">
        <button onClick={() => handleReorder(key, -1)} disabled={notSetUp || index === 0} aria-label={`Move ${label} up`} title="Move up"
          className="p-1.5 rounded-md text-[#504F58] hover:bg-black/5 disabled:opacity-25"><ArrowUp size={15} /></button>
        <button onClick={() => handleReorder(key, 1)} disabled={notSetUp || index === order.length - 1} aria-label={`Move ${label} down`} title="Move down"
          className="p-1.5 rounded-md text-[#504F58] hover:bg-black/5 disabled:opacity-25"><ArrowDown size={15} /></button>
      </div>
    )
  }

  const itemRow = (item: DigestCustomItem) => {
    const state = stateOf(item)
    const lastDay = customItemLastDay(item)
    const when = state === 'scheduled' ? `From ${formatDay(item.starts_on)}`
      : state === 'draft' ? null
      : lastDay ? `${state === 'ended' ? 'Ended' : 'Until'} ${formatDay(lastDay)}` : 'Until taken down'

    return (
      <li key={item.id} className="border border-[#F3E4BF] bg-[#FFFDF6] rounded-xl">
        <div className="flex items-center gap-2 sm:gap-3 px-3 py-2.5">
          {active.includes(item) && arrows(item.id, item.title)}
          <PenLine size={16} className="hidden sm:block shrink-0 text-[#B7791F]" />
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold text-[#0F1F3D] break-words">{item.title}</p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-[12px] text-[#6B6A73]">
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATES[state].cls}`}>{STATES[state].label}</span>
              <span>{item.repeats ? 'Every time' : 'Once per member'}</span>
              {when && <span>{when}</span>}
            </p>
          </div>
          <button onClick={() => setEditing(item)} aria-label={`Edit ${item.title}`} title="Edit" className="p-1.5 text-[#504F58] hover:text-navy"><Edit size={16} /></button>
          <button onClick={() => setDeleting(item.id)} aria-label={`Delete ${item.title}`} title="Delete" className="p-1.5 text-[#8A8F98] hover:text-red-600"><Trash2 size={16} /></button>
        </div>
        {deleting === item.id && (
          <div role="alert" className="flex flex-wrap items-center gap-2 px-3 py-2.5 border-t border-[#F3E4BF]">
            <p className="mr-auto text-[13px] text-[#181820]">Delete this item? This can&rsquo;t be undone.</p>
            <button onClick={() => setDeleting(null)} className="px-3 py-1.5 rounded-lg text-[13px] font-semibold text-[#504F58] hover:bg-black/5">Keep it</button>
            <button onClick={() => handleDeleteItem(item.id)} disabled={saving} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-[13px] font-semibold disabled:opacity-50">Delete</button>
          </div>
        )}
      </li>
    )
  }

  const sectionRow = (config: SectionConfig) => {
    const Icon = SECTION_ICONS[config.key]
    const isOpen = open === config.key
    return (
      <li key={config.key} className="border border-[#E4E4E8] bg-[#FAFAFA] rounded-xl overflow-hidden">
        <div className="flex items-center gap-2 sm:gap-3 px-3 py-1">
          {arrows(config.key, config.label)}
          <button onClick={() => setOpen(isOpen ? null : config.key)} aria-expanded={isOpen} className="flex-1 min-w-0 flex items-center gap-2 sm:gap-3 py-2 text-left">
            <Icon size={16} className="hidden sm:block shrink-0 text-[#504F58]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold text-[#0F1F3D]">{config.label}</span>
              <span className="block text-[12px] text-[#6B6A73]">{sectionSummary(config.key)}</span>
            </span>
            <ChevronDown size={17} className={`shrink-0 text-[#8A8F98] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
        {isOpen && (
          <DigestSectionPanel
            config={config}
            chosen={chosenOf(config.key)}
            available={availableOf(config.key)}
            fills={autofill[config.key]}
            search={search[config.key]}
            saving={saving}
            settingsMissing={notSetUp}
            onMove={(id, direction) => handleMove(config, id, direction)}
            onRemove={(id) => handleRemove(config, id)}
            onAdd={(id) => handleAdd(config, id)}
            onSearch={(query) => runSearch(config, query)}
            onAutofill={(enabled) => handleAutofill(config, enabled)}
          />
        )}
      </li>
    )
  }

  return (
    <div className="bg-white rounded-2xl border border-[#E4E4E8] overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 px-5 py-4 border-b border-[#F1F1F3]">
        <div>
          <div className="flex items-center gap-2">
            <ListOrdered size={16} className="text-[#504F58]" />
            <h2 className="text-[15px] font-bold text-[#0F1F3D]">What goes in the round-up</h2>
            {saving && <Loader size={13} className="animate-spin text-[#8A8F98]" />}
          </div>
          <p className="text-[13px] text-[#504F58] mt-1">
            The email follows this order. Write your own items, or open a section to choose what leads it.
          </p>
        </div>
        <button onClick={() => setEditing('new')} disabled={notSetUp}
          className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F1F3D] text-sm font-semibold text-white hover:bg-[#16294f] disabled:opacity-50">
          <Plus size={15} /> Write an item
        </button>
      </div>

      {notSetUp && (
        <div className="mx-5 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 flex items-start gap-2">
          <AlertTriangle size={14} className="text-amber-600 mt-0.5 shrink-0" />
          <div className="text-[13px] text-amber-900">
            <p className="font-semibold">The round-up needs a database update before it can be sent</p>
            <p className="mt-0.5">Run supabase/add-digest-custom-items.sql in the Supabase SQL editor, then reload this page.</p>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 flex items-start gap-2">
          <AlertTriangle size={14} className="text-red-600 mt-0.5 shrink-0" />
          <span className="text-[13px] text-red-800">{error}</span>
        </div>
      )}

      <ul className="p-4 sm:p-5 space-y-2">
        {order.map((key) => {
          const config = SECTIONS.find((section) => section.key === key)
          if (config) return sectionRow(config)
          const item = active.find(({ id }) => id === key)
          return item && itemRow(item)
        })}
      </ul>

      {inactive.length > 0 && (
        <details className="border-t border-[#F1F1F3] px-4 sm:px-5 py-3" open={inactive.some((item) => item.status === 'draft')}>
          <summary className="text-[13px] font-semibold text-[#504F58] cursor-pointer">Drafts and finished items ({inactive.length})</summary>
          <ul className="space-y-2 pt-3 pb-1">{inactive.map(itemRow)}</ul>
        </details>
      )}

      {editing && (
        <DigestItemDialog item={editing === 'new' ? null : editing} onSave={handleSaveItem} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}
