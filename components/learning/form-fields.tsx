'use client'

import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Loader, Plus, UploadCloud, X } from 'lucide-react'
import {
  LEARNING_FORMATS, LEARNING_TOPICS, LEARNING_TOPIC_KEYS, MAX_TAGS, addTag, attachmentFormat, formatSize, linkAttachment, topicStyle,
  type LearningAttachment, type LearningTopic,
} from '@/lib/learning'
import { FILE_ACCEPT, uploadLearningFile } from '@/lib/learning-files'

export function TopicField({ value, onChange }: { value: LearningTopic | ''; onChange: (topic: LearningTopic) => void }) {
  return (
    <div role="radiogroup" aria-label="Topic" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {LEARNING_TOPIC_KEYS.map((key) => {
        const { icon: Icon, label } = LEARNING_TOPICS[key]
        const on = value === key
        return (
          <label key={key} style={topicStyle(key)}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-navy ${on ? 'bg-[var(--lr)] text-[var(--lr-on)]' : 'bg-[var(--lr-tint)] text-[var(--lr-ink)] hover:ring-1 hover:ring-[var(--lr-ink)]'}`}>
            <input type="radio" name="topic" checked={on} onChange={() => onChange(key)} className="sr-only" />
            <Icon size={16} className="shrink-0" /> {label}
          </label>
        )
      })}
    </div>
  )
}

export function TagField({ value, onChange, topic, known }: {
  value: string[]
  onChange: (tags: string[]) => void
  topic: LearningTopic | ''
  /** Tags already on the site, most used first. */
  known: string[]
}) {
  const [text, setText] = useState('')
  const all = [...new Set([...known, ...LEARNING_TOPIC_KEYS.flatMap((k) => LEARNING_TOPICS[k].tags)])]
  const typed = text.trim().toLowerCase()
  const unused = (tags: string[]) => tags.filter((t) => !value.some((v) => v.toLowerCase() === t.toLowerCase()))
  const suggestions = unused(typed ? all.filter((t) => t.toLowerCase().includes(typed)) : topic ? LEARNING_TOPICS[topic].tags : known).slice(0, 12)
  const add = (raw: string) => { onChange(addTag(value, raw, all)); setText('') }
  const full = value.length >= MAX_TAGS

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg border border-border bg-white focus-within:border-navy">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-md bg-navy text-white text-[13px] font-medium">
            {t}<button type="button" onClick={() => onChange(value.filter((v) => v !== t))} aria-label={`Remove ${t}`} className="p-0.5 hover:bg-white/20 rounded"><X size={13} /></button>
          </span>
        ))}
        <input id="lr-tags" value={text} disabled={full} placeholder={full ? `${MAX_TAGS} tags is the most you can add` : 'Type a tag and press Enter'}
          onChange={(e) => { if (/[,\n]/.test(e.target.value)) add(e.target.value); else setText(e.target.value) }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); if (typed) add(text) }
            if (e.key === 'Backspace' && !text) onChange(value.slice(0, -1))
          }}
          onBlur={() => { if (typed) add(text) }}
          className="flex-1 min-w-[190px] h-8 px-1.5 text-base sm:text-sm bg-transparent outline-none" />
      </div>
      {!full && suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2" aria-label="Suggested tags" role="group">
          {suggestions.map((t) => (
            // Before the text box loses focus, or a half-typed tag is added too.
            <button key={t} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(t)} className="lr-tag border border-border"><Plus size={11} className="inline -mt-0.5" /> {t}</button>
          ))}
        </div>
      )}
    </div>
  )
}

interface Upload { id: string; name: string; percent: number }

export function AttachmentField({ value, onAdd, onChange, onBusy }: {
  value: LearningAttachment[]
  /** Separate from onChange because uploads finish after later edits. */
  onAdd: (item: LearningAttachment) => void
  onChange: (items: LearningAttachment[]) => void
  onBusy: (busy: boolean) => void
}) {
  const [uploads, setUploads] = useState<Upload[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [link, setLink] = useState('')
  const [over, setOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const addFiles = async (files: File[]) => {
    if (files.length === 0) return
    setErrors([])
    onBusy(true)
    // One at a time, so a slow connection finishes something rather than nothing.
    const queue = files.map((file) => ({ file, id: crypto.randomUUID() }))
    setUploads(queue.map(({ id, file }) => ({ id, name: file.name, percent: 0 })))
    for (const { file, id } of queue) {
      try {
        onAdd(await uploadLearningFile(file, { onProgress: (percent) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, percent } : x))) }))
      } catch (err) { setErrors((e) => [...e, err instanceof Error ? err.message : `${file.name} did not upload`]) }
      setUploads((u) => u.filter((x) => x.id !== id))
    }
    onBusy(false)
  }

  const addLink = () => {
    const item = linkAttachment(link)
    if (!item) { setErrors(['That doesn’t look like a web address']); return }
    setErrors([])
    onAdd(item)
    setLink('')
  }

  const patch = (i: number, changes: Partial<LearningAttachment>) => onChange(value.map((a, n) => (n === i ? { ...a, ...changes } : a)))
  const moveUp = (i: number) => onChange(value.map((a, n) => (n === i - 1 ? value[i] : n === i ? value[i - 1] : a)))

  return (
    <div className="space-y-3">
      <button type="button" onClick={() => fileRef.current?.click()} disabled={uploads.length > 0}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (uploads.length === 0) addFiles([...e.dataTransfer.files]) }}
        className={`w-full rounded-xl border-2 border-dashed px-4 py-8 text-center ${over ? 'border-navy bg-navy/5' : 'border-foreground/25 bg-white hover:border-navy'}`}>
        <UploadCloud size={28} className="mx-auto text-navy" />
        <span className="block text-sm font-semibold mt-2">Choose files, or drop them here</span>
        <span className="block text-xs text-foreground/75 mt-1">PDF, Word, PowerPoint, images, video or audio, up to 100 MB each</span>
      </button>
      <input ref={fileRef} type="file" multiple hidden accept={FILE_ACCEPT} onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; addFiles(files) }} />

      <div className="flex gap-2">
        <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLink() } }}
          aria-label="Video or web link" placeholder="Or paste a YouTube, Vimeo or web link" className="flex-1 min-w-0 h-11 px-3 rounded-lg border border-border bg-white text-base sm:text-sm outline-none focus:border-navy" />
        <button type="button" onClick={addLink} disabled={!link.trim()} className="lr-button lr-button-quiet">Add link</button>
      </div>

      {errors.length > 0 && <div role="alert" className="text-sm text-red-700 space-y-1">{errors.map((e) => <p key={e}>{e}</p>)}</div>}

      {(value.length > 0 || uploads.length > 0) && (
        <ul className="rounded-lg border border-border bg-white divide-y divide-border">
          {value.map((a, i) => {
            const { icon: Icon, label } = LEARNING_FORMATS[attachmentFormat(a)]
            return (
              <li key={a.path ?? `${a.url}-${i}`} className="flex items-center gap-2.5 px-3 py-2">
                <Icon size={18} className="shrink-0 text-navy" />
                <div className="flex-1 min-w-0">
                  <input value={a.name} onChange={(e) => patch(i, { name: e.target.value })} aria-label="Name shown to members"
                    onBlur={() => { if (!a.name.trim()) patch(i, { name: label }) }}
                    className="w-full h-8 px-1.5 -ml-1.5 text-base sm:text-sm font-semibold rounded border border-transparent hover:border-border focus:border-navy outline-none" />
                  <p className="text-xs text-foreground/75 truncate">{a.url ?? [label, formatSize(a.size)].filter(Boolean).join(', ')}</p>
                </div>
                {value.length > 1 && (
                  <>
                    <button type="button" onClick={() => moveUp(i)} disabled={i === 0} aria-label={`Move ${a.name} up`} className="p-1.5 disabled:opacity-25"><ArrowUp size={16} /></button>
                    <button type="button" onClick={() => moveUp(i + 1)} disabled={i === value.length - 1} aria-label={`Move ${a.name} down`} className="p-1.5 disabled:opacity-25"><ArrowDown size={16} /></button>
                  </>
                )}
                <button type="button" onClick={() => onChange(value.filter((_, n) => n !== i))} aria-label={`Remove ${a.name}`} className="p-1.5 hover:text-red-700"><X size={17} /></button>
              </li>
            )
          })}
          {uploads.map((u) => (
            <li key={u.id} className="px-3 py-2.5">
              <p className="flex items-center gap-2 text-sm font-medium"><Loader size={15} className="animate-spin shrink-0" /> <span className="truncate">{u.name}</span> <span className="ml-auto">{u.percent}%</span></p>
              <div className="h-1.5 rounded-full bg-black/10 mt-2 overflow-hidden"><div className="h-full bg-navy transition-[width]" style={{ width: `${u.percent}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
