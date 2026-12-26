'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Check, Loader, PenLine, Send, UploadCloud } from 'lucide-react'
import { AttachmentField, TagField, TopicField } from '@/components/learning/form-fields'
import {
  EMPTY_LEARNING_FORM, isLearningTopic, learningPayload, resourceHref, resourcePaths, topicStyle, validateLearningForm,
  type DocNode, type LearningAttachment, type LearningForm, type LearningResource, type LearningStatus,
} from '@/lib/learning'
import { countTags, loadPublishedCards, loadResource, notifyLearning, publishResource } from '@/lib/learning-data'
import { removeUnusedFiles } from '@/lib/learning-files'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/use-auth'

const ArticleEditor = dynamic(() => import('@/components/learning/article-editor'), {
  ssr: false,
  loading: () => <div className="h-[420px] rounded-xl border border-border bg-white" />,
})

const AUTOSAVE_MS = 3000
const OPEN: LearningStatus[] = ['draft', 'pending', 'changes']

const toForm = (r: LearningResource): LearningForm => ({
  kind: r.kind, topic: r.topic, title: r.title, summary: r.summary ?? '', tags: r.tags, body: r.body, attachments: r.attachments, edit_note: r.edit_note ?? '',
})
const snapshot = (form: LearningForm) => JSON.stringify(learningPayload(form))

/** The saved row behind the form, once there is one. */
interface Saved { id: string; status: LearningStatus; version: number }

export default function ContributePage() {
  return <Suspense><Loaded /></Suspense>
}

interface Start {
  form: LearningForm
  saved: Saved | null
  /** Set when this is an edit to a page that is already published. */
  live: LearningResource | null
  mine: boolean
}

/** Works out what the form should open with, then hands over to it. */
function Loaded() {
  const params = useSearchParams()
  const { user, isEditor } = useAuth()
  // Read once: the form adds ?id= to the address after its first save.
  const [request] = useState(() => ({ id: params.get('id'), edit: params.get('edit'), topic: params.get('topic') }))
  const [start, setStart] = useState<Start | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const userId = user?.id
  // Once only: a session refresh must not reopen the form over what's been typed.
  const started = useRef(false)

  useEffect(() => {
    if (!userId || started.current) return
    started.current = true
    const open = (r: LearningResource, live: LearningResource | null): Start =>
      ({ form: toForm(r), saved: { id: r.id, status: r.status, version: r.version }, live, mine: r.author_id === userId })
    ;(async () => {
      if (request.edit) {
        const live = await loadResource(request.edit)
        if (live?.status !== 'published') return setProblem('That page is no longer published, so it can’t be edited.')
        // Carry on with an unfinished edit of the same page rather than starting another.
        const { data } = await createClient().from('learning_resources').select('id')
          .eq('revises_id', live.id).eq('author_id', userId).in('status', OPEN).order('created_at', { ascending: false }).limit(1)
        const unfinished = data?.[0] ? await loadResource(data[0].id) : null
        return setStart(unfinished ? open(unfinished, live) : { form: { ...toForm(live), edit_note: '' }, saved: null, live, mine: true })
      }
      if (request.id) {
        const row = await loadResource(request.id)
        if (!row || !OPEN.includes(row.status) || (row.author_id !== userId && !isEditor)) return setProblem('This can’t be edited. It may already have been published or deleted.')
        return setStart(open(row, row.revises_id ? await loadResource(row.revises_id) : null))
      }
      setStart({ form: { ...EMPTY_LEARNING_FORM, topic: isLearningTopic(request.topic) ? request.topic : '' }, saved: null, live: null, mine: true })
    })().catch((err) => {
      console.error('[Learning] load failed:', err)
      setProblem('We couldn’t open this. Please refresh the page to try again.')
    })
  }, [request, userId, isEditor])

  if (problem) {
    return (
      <div className="rounded-xl bg-white border border-border px-6 py-16 text-center max-w-3xl">
        <p className="font-semibold">{problem}</p>
        <Link href="/members/learning/mine" className="lr-button mt-5">My contributions</Link>
      </div>
    )
  }
  if (!start) return <div className="py-24 flex justify-center"><Loader size={28} className="animate-spin text-navy" /></div>
  return <ContributeForm start={start} canPublish={isEditor} userId={userId!} />
}

function ContributeForm({ start, canPublish, userId }: { start: Start; canPublish: boolean; userId: string }) {
  const router = useRouter()
  const { live, mine } = start
  const [form, setForm] = useState(start.form)
  const [status, setStatus] = useState<LearningStatus>(start.saved?.status ?? 'draft')
  const [savedForm, setSavedForm] = useState(() => (start.saved || live ? snapshot(start.form) : snapshot(EMPTY_LEARNING_FORM)))
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>(start.saved ? 'saved' : 'idle')
  const [working, setWorking] = useState<'save' | 'submit' | 'publish' | null>(null)
  const [uploads, setUploads] = useState(0)
  const [declared, setDeclared] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [knownTags, setKnownTags] = useState<string[]>([])

  const latest = useRef(form)
  useEffect(() => { latest.current = form }, [form])
  const saved = useRef(start.saved)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  /** Every file this form has held, so removed ones can be tidied up at the end. */
  const files = useRef(new Set(resourcePaths(start.form)))

  const current = useMemo(() => snapshot(form), [form])
  const dirty = current !== savedForm

  useEffect(() => { loadPublishedCards().then((c) => setKnownTags(countTags(c).map(([t]) => t))).catch(() => {}) }, [])

  const set = useCallback((patch: Partial<LearningForm>) => { setErrors([]); setForm((f) => ({ ...f, ...patch })) }, [])
  const setBody = useCallback((body: DocNode) => {
    for (const p of resourcePaths({ body, attachments: [] })) files.current.add(p)
    set({ body })
  }, [set])
  const addAttachment = useCallback((item: LearningAttachment) => {
    if (item.path) files.current.add(item.path)
    setForm((f) => ({ ...f, attachments: [...f.attachments, item] }))
  }, [])
  const onBusy = useCallback((busy: boolean) => setUploads((n) => n + (busy ? 1 : -1)), [])

  /** Saves the form as it is now. Calls run one after another, never at once. */
  const save = useCallback((nextStatus?: LearningStatus): Promise<Saved> => {
    const job = queue.current.then(async () => {
      const table = createClient().from('learning_resources')
      const formNow = latest.current
      const row = { ...learningPayload(formNow), status: nextStatus ?? saved.current?.status ?? 'draft' }
      const columns = 'id, status, version'
      setSaveState('saving')
      const { data, error } = saved.current
        // The version check stops two tabs, or an author and an admin, overwriting each other.
        ? await table.update(row).eq('id', saved.current.id).eq('version', saved.current.version).select(columns)
        : await table.insert({ ...row, author_id: userId, revises_id: live?.id ?? null, base_version: live?.version ?? null }).select(columns)
      if (error) throw new Error(error.message)
      if (!data?.[0]) throw new Error('This was changed somewhere else, or has already been published. Copy anything you need, then reload the page.')
      const result = data[0] as Saved
      if (!saved.current) window.history.replaceState(null, '', `/members/learning/contribute?id=${result.id}`)
      saved.current = result
      setStatus(result.status)
      setSavedForm(snapshot(formNow))
      setSaveState('saved')
      return result
    })
    job.catch((err) => { console.error('[Learning] save failed:', err); setSaveState('failed') })
    queue.current = job.catch(() => {})
    return job
  }, [live, userId])

  // Drafts save themselves. Anything an admin might be reading does not.
  const canAutosave = status === 'draft' && dirty && !working && !!form.title.trim() && !!form.topic
  useEffect(() => {
    if (!canAutosave) return
    const timer = setTimeout(() => { save().catch(() => {}) }, AUTOSAVE_MS)
    return () => clearTimeout(timer)
  }, [canAutosave, current, save])

  // Leaving by a link on the page: save now instead of waiting.
  const flush = useRef(false)
  useEffect(() => { flush.current = canAutosave }, [canAutosave])
  useEffect(() => () => { if (flush.current) save().catch(() => {}) }, [save])

  // Closing the tab or browser.
  useEffect(() => {
    if (!dirty && uploads === 0) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, uploads])

  const finish = async (how: 'save' | 'submit' | 'publish') => {
    const found = validateLearningForm(form, how !== 'save')
    if (how !== 'save' && live && mine && snapshot({ ...form, edit_note: '' }) === snapshot({ ...toForm(live), edit_note: '' })) found.push('You haven’t changed anything yet')
    if (how !== 'save' && mine && !declared) found.push('Tick the box to confirm this can be shared')
    setErrors(found)
    if (found.length > 0) return
    setWorking(how)
    try {
      const result = await save(how === 'save' ? undefined : 'pending')
      if (how === 'save') { setWorking(null); return }
      const kept = new Set(resourcePaths(latest.current))
      let next = '/members/learning/mine?sent=1'
      if (how === 'publish') next = `/members/learning/${await publishResource(result)}`
      else notifyLearning(result.id)
      removeUnusedFiles([...files.current].filter((p) => !kept.has(p)))
      router.push(next)
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Something went wrong'])
      setWorking(null)
    }
  }

  const disabled = !!working || uploads > 0
  const spinner = <Loader size={15} className="animate-spin" />
  const heading = live ? 'Suggest an edit' : !mine ? 'Edit submission' : start.saved ? 'Edit your contribution' : 'Contribute'
  const label = 'block text-[15px] font-bold text-foreground mb-2'
  const hint = 'text-[13px] text-foreground/75 -mt-1.5 mb-2'
  const input = 'w-full px-3.5 rounded-lg border border-border bg-white outline-none focus:border-navy'

  const editor = <ArticleEditor initial={start.form.body} onChange={setBody} onBusy={onBusy} />
  const attachments = <AttachmentField value={form.attachments} onAdd={addAttachment} onChange={(items) => set({ attachments: items })} onBusy={onBusy} />

  return (
    <div style={form.topic ? topicStyle(form.topic) : undefined} className="max-w-3xl">
      <Link href={live ? resourceHref(live) : '/members/learning'} className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline"><ArrowLeft size={15} /> {live ? live.title : 'Learning resources'}</Link>
      <h1 className="text-2xl sm:text-3xl font-bold text-foreground mt-3">{heading}</h1>
      <p className="text-sm text-foreground/80 mt-1">
        {live ? 'The published page stays as it is until an admin approves your changes.' : 'An admin reads everything before it is published. Your name appears as the author.'}
      </p>

      <div className="space-y-8 mt-7">
        <div role="radiogroup" aria-label="What are you adding?" className="grid sm:grid-cols-2 gap-3">
          {([
            ['article', PenLine, 'Write an article', 'Revision notes with headings, tables, images and links'],
            ['upload', UploadCloud, 'Upload material', 'Slides, PDFs, videos, images or audio you already have'],
          ] as const).map(([kind, Icon, title, text]) => (
            <label key={kind} className={`flex gap-3 p-4 rounded-xl border-2 bg-white cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-navy ${form.kind === kind ? 'border-navy' : 'border-border hover:border-foreground/40'}`}>
              <input type="radio" name="kind" checked={form.kind === kind} onChange={() => set({ kind })} className="sr-only" />
              <Icon size={22} className="shrink-0 mt-0.5 text-navy" />
              <span><span className="block font-bold text-navy">{title}</span><span className="block text-[13px] mt-0.5">{text}</span></span>
              {form.kind === kind && <Check size={18} className="ml-auto shrink-0 text-navy" />}
            </label>
          ))}
        </div>

        <div>
          <label htmlFor="lr-title" className={label}>Title</label>
          <input id="lr-title" value={form.title} maxLength={150} onChange={(e) => set({ title: e.target.value })} className={`${input} h-12 text-lg font-semibold`} />
        </div>

        <div>
          <p className={label}>Topic</p>
          <TopicField value={form.topic} onChange={(topic) => set({ topic })} />
        </div>

        {/* Both stay mounted so that switching type never loses anything. */}
        <div className="flex flex-col gap-8">
          <div className={form.kind === 'upload' ? 'order-2' : ''}>
            <p className={label}>{form.kind === 'article' ? 'Article' : <>Notes <span className="font-normal">(optional)</span></>}</p>
            {form.kind === 'article' && <p className={hint}>Headings become the contents list. Use Link to point to other articles here.</p>}
            {editor}
          </div>
          <div>
            <p className={label}>{form.kind === 'article' ? <>Files and videos <span className="font-normal">(optional)</span></> : 'Files and videos'}</p>
            {attachments}
          </div>
        </div>

        <div>
          <label htmlFor="lr-summary" className={label}>Summary <span className="font-normal">(optional)</span></label>
          <p className={hint}>One or two sentences, shown in the library and at the top of the page.</p>
          <textarea id="lr-summary" rows={2} maxLength={280} value={form.summary} onChange={(e) => set({ summary: e.target.value })} className={`${input} py-2.5 text-base sm:text-sm`} />
        </div>

        <div>
          <label htmlFor="lr-tags" className={label}>Tags</label>
          <TagField value={form.tags} onChange={(tags) => set({ tags })} topic={form.topic} known={knownTags} />
        </div>

        {live && (
          <div>
            <label htmlFor="lr-editnote" className={label}>What did you change, and why? <span className="font-normal">(optional)</span></label>
            <textarea id="lr-editnote" rows={2} maxLength={500} value={form.edit_note} onChange={(e) => set({ edit_note: e.target.value })} className={`${input} py-2.5 text-base sm:text-sm`} />
          </div>
        )}

        {mine && (
          <label className="flex items-start gap-3 p-4 rounded-xl bg-white border border-border text-sm cursor-pointer">
            <input type="checkbox" checked={declared} onChange={(e) => { setDeclared(e.target.checked); setErrors([]) }} className="w-[18px] h-[18px] mt-0.5 shrink-0 accent-navy" />
            <span>Nothing here could identify a patient, including in images, videos and scans, and I have the right to share all of it.</span>
          </label>
        )}

        {errors.length > 0 && <div role="alert" className="p-4 rounded-xl bg-red-50 text-red-800 text-sm font-medium space-y-1">{errors.map((e) => <p key={e}>{e}</p>)}</div>}

        <div className="flex flex-wrap items-center gap-3 pb-6">
          {status === 'pending'
            ? canPublish && <button type="button" onClick={() => finish('publish')} disabled={disabled} className="lr-button">{working === 'publish' ? spinner : <Check size={15} />} Save and publish</button>
            : <button type="button" onClick={() => finish('submit')} disabled={disabled} className="lr-button">{working === 'submit' ? spinner : <Send size={15} />} {status === 'changes' ? 'Submit again' : 'Submit for approval'}</button>}
          {canPublish && mine && status !== 'pending' && <button type="button" onClick={() => finish('publish')} disabled={disabled} className="lr-button lr-button-quiet">{working === 'publish' ? spinner : <Check size={15} />} Publish now</button>}
          <button type="button" onClick={() => finish('save')} disabled={disabled || !dirty} className="lr-button lr-button-quiet">{working === 'save' ? spinner : null} {status === 'draft' ? 'Save draft' : 'Save changes'}</button>
          <span role="status" className={`text-sm ${saveState === 'failed' ? 'text-red-700 font-semibold' : 'text-foreground/75'}`}>
            {uploads > 0 ? 'Waiting for uploads to finish' : saveState === 'saving' ? 'Saving…' : saveState === 'failed' ? 'Not saved' : dirty ? (status === 'draft' && !canAutosave ? 'Add a title and topic to save a draft' : 'Unsaved changes') : saveState === 'saved' ? 'All changes saved' : ''}
          </span>
        </div>
      </div>
    </div>
  )
}
