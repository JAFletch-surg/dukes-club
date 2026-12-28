'use client'

import { ArrowUp, ArrowDown, X, Plus, Search } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import type { DigestSectionKey } from '@/lib/emails/digest-custom'

export interface OrderItem {
  id: string
  title: string
  date: string | null
  digest_rank: number | null
}

export interface SectionConfig {
  key: DigestSectionKey
  table: string
  label: string
  noun: string
  /** How many the email shows at most — mirrors MAX_* in lib/emails/digest.ts. */
  limit: number
  dateField: string
  autofillColumn: string
  autofillHint: string
}

export const SECTIONS: SectionConfig[] = [
  {
    key: 'events',
    table: 'events',
    label: 'Upcoming events',
    noun: 'event',
    limit: 4,
    dateField: 'starts_at',
    autofillColumn: 'events_autofill',
    autofillHint: 'the next events coming up',
  },
  {
    key: 'posts',
    table: 'posts',
    label: 'Latest news',
    noun: 'post',
    limit: 5,
    dateField: 'published_at',
    autofillColumn: 'posts_autofill',
    autofillHint: 'whatever has been published since each member last heard from you',
  },
  {
    key: 'bulletin',
    table: 'bulletin_posts',
    label: 'From the bulletin board',
    noun: 'notice',
    limit: 4,
    dateField: 'published_at',
    autofillColumn: 'bulletin_autofill',
    autofillHint: 'whatever has been pinned up since each member last heard from you',
  },
  {
    key: 'videos',
    table: 'videos',
    label: 'New in the video library',
    noun: 'video',
    limit: 3,
    dateField: 'published_at',
    autofillColumn: 'videos_autofill',
    autofillHint: 'whatever has been published since each member last heard from you',
  },
]

const fmtDate = (date: string | null) =>
  date ? new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

/** What goes in one of the built-in sections: the chosen items, then auto-fill. */
export default function DigestSectionPanel({
  config, chosen, available, fills, search, saving, settingsMissing, onMove, onRemove, onAdd, onSearch, onAutofill,
}: {
  config: SectionConfig
  chosen: OrderItem[]
  available: OrderItem[]
  fills: boolean
  search: string
  saving: boolean
  settingsMissing: boolean
  onMove: (id: string, direction: -1 | 1) => void
  onRemove: (id: string) => void
  onAdd: (id: string) => void
  onSearch: (query: string) => void
  onAutofill: (enabled: boolean) => void
}) {
  const remaining = Math.max(0, config.limit - chosen.length)

  return (
    <div className="border-t border-[#EFEFF2] bg-white">
      {/* Chosen */}
      <div className="px-4 pt-3">
        <p className="text-[11px] font-bold uppercase tracking-wide text-[#8A8F98] mb-2">
          In the next round-up
        </p>

        {chosen.length === 0 ? (
          <p className="text-[13px] text-[#8A8F98] pb-3">
            Nothing chosen.{' '}
            {fills
              ? `The email will pick from ${config.autofillHint} automatically.`
              : 'With auto-fill off, this section will be left out of the email entirely.'}
          </p>
        ) : (
          <div className="space-y-1 pb-1">
            {chosen.map((item, index) => (
              <div
                key={item.id}
                className="flex items-center gap-3 px-3 py-2 rounded-lg bg-[#FFFDF6] border border-[#F3E4BF]"
              >
                <span className="w-4 text-[12px] font-bold text-[#B7791F] shrink-0">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-[#181820] truncate">{item.title}</p>
                  <p className="text-[11px] text-[#8A8F98]">{fmtDate(item.date)}</p>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={() => onMove(item.id, -1)}
                    disabled={saving || index === 0}
                    title="Move up"
                    className="p-1.5 rounded-md text-[#504F58] hover:bg-white disabled:opacity-25"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    onClick={() => onMove(item.id, 1)}
                    disabled={saving || index === chosen.length - 1}
                    title="Move down"
                    className="p-1.5 rounded-md text-[#504F58] hover:bg-white disabled:opacity-25"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    onClick={() => onRemove(item.id)}
                    disabled={saving}
                    title="Remove from the round-up"
                    className="p-1.5 rounded-md text-[#8A8F98] hover:bg-white hover:text-red-600 disabled:opacity-25"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Auto-fill */}
      <div className="flex items-center justify-between gap-4 px-4 py-3 mt-2 border-t border-[#F5F5F7]">
        <div>
          <p className="text-[13px] font-semibold text-[#181820]">
            Fill the remaining {remaining === 1 ? 'slot' : 'slots'} automatically
          </p>
          <p className="text-[12px] text-[#8A8F98] mt-0.5">
            {fills
              ? chosen.length > 0
                ? `${chosen.length} chosen ${chosen.length === 1 ? `${config.noun} leads` : `${config.noun}s lead`}, then up to ${remaining} more picked from ${config.autofillHint}.`
                : `Picked from ${config.autofillHint}.`
              : chosen.length > 0
                ? `Off — the email sends exactly these ${chosen.length}, and nothing else.`
                : 'Off — and nothing chosen, so this section will be left out.'}
          </p>
        </div>
        <Switch
          checked={fills}
          disabled={saving || settingsMissing}
          onCheckedChange={(checked) => onAutofill(checked)}
        />
      </div>

      {chosen.length > 0 && (
        <div className="px-4 pb-3">
          <p className="text-[12px] text-[#8A6100] bg-[#FFFBEB] border border-[#F3E4BF] rounded-lg px-3 py-2">
            Chosen items go to <strong>every</strong> member of this section, including those
            who have already seen them, and stay in every issue until you remove them.
          </p>
        </div>
      )}

      {/* Add */}
      <div className="px-4 py-3 border-t border-[#F5F5F7] bg-[#FCFCFD]">
        <div className="flex items-center justify-between gap-3 mb-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#8A8F98]">
            Add {config.noun === 'event' ? 'an' : 'a'} {config.noun}
          </p>
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#B3B7BE]" />
            <input
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Search by title..."
              className="w-44 sm:w-56 pl-7 pr-2 py-1.5 rounded-lg border border-[#E4E4E8] text-[12px] focus:outline-none focus:ring-2 focus:ring-[#0F1F3D]/10 focus:border-[#0F1F3D]/30"
            />
          </div>
        </div>

        {available.length === 0 ? (
          <p className="text-[13px] text-[#8A8F98] py-1">
            {search.trim()
              ? 'Nothing matches that search.'
              : `No other published ${config.noun}s available.`}
          </p>
        ) : (
          <div className="max-h-52 overflow-y-auto -mx-1 px-1">
            {available.map((item) => (
              <button
                key={item.id}
                onClick={() => onAdd(item.id)}
                disabled={saving}
                className="w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-white disabled:opacity-40"
              >
                <Plus size={14} className="text-[#8A8F98] shrink-0" />
                <span className="min-w-0 flex-1 text-[13px] text-[#181820] truncate">{item.title}</span>
                <span className="text-[11px] text-[#B3B7BE] shrink-0">{fmtDate(item.date)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
