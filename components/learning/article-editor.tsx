'use client'

import { useEffect, useRef, useState } from 'react'
import { Placeholder } from '@tiptap/extensions'
import { TableKit } from '@tiptap/extension-table'
import {
  EditorContent, Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes, useEditor, useEditorState,
  type Editor, type JSONContent, type NodeViewProps,
} from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  Bold, FileText, ImagePlus, Italic, Lightbulb, Link2, List, ListOrdered, Loader, Redo2, Table2, Trash2, Undo2, Unlink,
} from 'lucide-react'
import { parseUrl } from '@/lib/calendar-dates'
import { resourceHref, safeHref, type DocNode } from '@/lib/learning'
import { IMAGE_ACCEPT, uploadLearningFile, useSignedUrls } from '@/lib/learning-files'
import { createClient } from '@/lib/supabase/client'

/* ── Nodes this site adds. ArticleBody has the matching display side. ── */

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  parseHTML: () => [{ tag: 'aside' }],
  renderHTML: ({ HTMLAttributes }) => ['aside', mergeAttributes(HTMLAttributes, { class: 'lr-callout' }), 0],
})

function FigureView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const path = node.attrs.path as string
  const { urls } = useSignedUrls([path])
  return (
    <NodeViewWrapper as="figure" className={selected ? 'lr-selected' : ''}>
      {urls[path] ? <img src={urls[path]} alt="" /> : <div className="lr-missing">{urls[path] === null ? 'This image could not be loaded' : 'Loading image…'}</div>}
      <div className="flex items-center gap-2 mt-2">
        <input
          value={node.attrs.caption ?? ''} onChange={(e) => updateAttributes({ caption: e.target.value })}
          placeholder="Caption: what does this image show?" aria-label="Image caption"
          className="flex-1 min-w-0 h-9 px-3 text-sm border border-border rounded-md bg-white"
        />
        <button type="button" onClick={deleteNode} aria-label="Remove image" className="p-2 text-foreground/60 hover:text-red-700"><Trash2 size={16} /></button>
      </div>
    </NodeViewWrapper>
  )
}

const Figure = Node.create({
  name: 'figure',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    // The bucket path, not a web address: signed links expire.
    path: { default: null, parseHTML: (el) => el.getAttribute('data-path'), renderHTML: (a) => ({ 'data-path': a.path }) },
    caption: { default: '', parseHTML: (el) => el.getAttribute('data-caption') ?? '', renderHTML: (a) => ({ 'data-caption': a.caption }) },
  }),
  parseHTML: () => [{ tag: 'figure[data-path]' }],
  renderHTML: ({ HTMLAttributes }) => ['figure', HTMLAttributes],
  addNodeView: () => ReactNodeViewRenderer(FigureView),
})

const EXTENSIONS = [
  StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false, link: { openOnClick: false, isAllowedUri: (url) => !!safeHref(url) } }),
  TableKit.configure({ table: { resizable: false } }),
  Placeholder.configure({ placeholder: 'Start writing, or paste from Word…' }),
  Callout,
  Figure,
]

/** The stored document only has two heading levels, so pasted ones are mapped. */
const mapHeadings = (html: string) =>
  html.replace(/<(\/?)h1\b/gi, '<$1h2').replace(/<(\/?)h[4-6]\b/gi, '<$1h3')

export default function ArticleEditor({ initial, onChange, onBusy }: {
  /** Read once. Remount with a new key to load a different document. */
  initial: DocNode | null
  onChange: (doc: DocNode) => void
  onBusy?: (busy: boolean) => void
}) {
  const [upload, setUpload] = useState<{ percent: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  // The editor keeps its first options, so its callbacks reach these by ref.
  const latest = useRef<{ onChange: (doc: DocNode) => void; addImages?: (files: File[]) => void }>({ onChange })

  const editor = useEditor({
    immediatelyRender: false,
    extensions: EXTENSIONS,
    content: initial as JSONContent | null,
    onUpdate: ({ editor }) => latest.current.onChange(editor.getJSON() as DocNode),
    editorProps: {
      attributes: { class: 'lr-body lr-editing', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Article text' },
      transformPastedHTML: mapHeadings,
      handlePaste: (_view, event) => takeImages(event.clipboardData),
      handleDrop: (_view, event, _slice, moved) => !moved && takeImages(event.dataTransfer),
    },
  })

  /** Pasted or dropped pictures are uploaded; anything else is left alone. */
  function takeImages(data: DataTransfer | null): boolean {
    // Word puts a picture of the text on the clipboard beside the text itself.
    if (!data || data.types.includes('text/html')) return false
    const images = [...data.files].filter((f) => f.type.startsWith('image/'))
    if (images.length > 0) latest.current.addImages?.(images)
    return images.length > 0
  }

  const addImages = async (files: File[]) => {
    setError(null)
    onBusy?.(true)
    for (const file of files) {
      setUpload({ percent: 0 })
      try {
        const { path } = await uploadLearningFile(file, { imagesOnly: true, onProgress: (percent) => setUpload({ percent }) })
        editor?.chain().focus().insertContent({ type: 'figure', attrs: { path, caption: '' } }).run()
      } catch (err) { setError(err instanceof Error ? err.message : 'The image did not upload') }
    }
    setUpload(null)
    onBusy?.(false)
  }
  useEffect(() => { latest.current = { onChange, addImages } })

  if (!editor) return <div className="h-[420px] rounded-xl border border-border bg-white" />

  return (
    <div className="rounded-xl border border-border bg-white">
      <Toolbar editor={editor} linking={linking} onLink={() => setLinking((v) => !v)} onImage={() => fileRef.current?.click()} uploading={upload} />
      {linking && <LinkPanel editor={editor} onClose={() => setLinking(false)} />}
      {error && <p role="alert" className="px-4 py-2 text-sm text-red-700 bg-red-50">{error}</p>}
      <EditorContent editor={editor} />
      <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} multiple hidden
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) addImages(files) }} />
    </div>
  )
}

function Toolbar({ editor, linking, onLink, onImage, uploading }: {
  editor: Editor
  linking: boolean
  onLink: () => void
  onImage: () => void
  uploading: { percent: number } | null
}) {
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }), bold: e.isActive('bold'), italic: e.isActive('italic'),
      bullets: e.isActive('bulletList'), numbers: e.isActive('orderedList'), callout: e.isActive('callout'), table: e.isActive('table'),
      link: e.isActive('link'), undo: e.can().undo(), redo: e.can().redo(),
    }),
  })
  const run = () => editor.chain().focus()

  const button = (label: string, Icon: typeof Bold | null, onClick: () => void, active = false, disabled = false, text?: string) => (
    <button key={label} type="button" onClick={onClick} disabled={disabled} aria-pressed={active} title={label} aria-label={label}
      // Keep the selection in the text while a button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      className={`h-9 min-w-8 px-[7px] inline-flex items-center justify-center gap-1.5 rounded-md text-[13px] font-semibold disabled:opacity-30 ${active ? 'bg-navy text-white' : 'text-foreground hover:bg-black/5'}`}>
      {Icon && <Icon size={17} />}{text && <span className={Icon ? 'hidden sm:inline' : ''}>{text}</span>}
    </button>
  )
  const rule = <span className="w-px self-stretch my-1.5 mx-0.5 bg-border" />

  return (
    <div role="toolbar" aria-label="Formatting" className="sticky -top-4 lg:-top-6 z-10 bg-white border-b border-border rounded-t-xl px-2 py-1.5">
      <div className="flex flex-wrap items-center gap-0.5">
        {button('Heading', null, () => run().toggleHeading({ level: 2 }).run(), on.h2, false, 'Heading')}
        {button('Subheading', null, () => run().toggleHeading({ level: 3 }).run(), on.h3, false, 'Subheading')}
        {rule}
        {button('Bold', Bold, () => run().toggleBold().run(), on.bold)}
        {button('Italic', Italic, () => run().toggleItalic().run(), on.italic)}
        {rule}
        {button('Bullet list', List, () => run().toggleBulletList().run(), on.bullets)}
        {button('Numbered list', ListOrdered, () => run().toggleOrderedList().run(), on.numbers)}
        {rule}
        {button('Link', Link2, onLink, linking || on.link, false, 'Link')}
        {button('Key point', Lightbulb, () => run().toggleWrap('callout').run(), on.callout, false, 'Key point')}
        {button('Table', Table2, () => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), on.table, on.table, 'Table')}
        {button('Image', ImagePlus, onImage, false, !!uploading, 'Image')}
        {uploading && <span className="inline-flex items-center gap-1.5 text-xs font-medium px-1"><Loader size={13} className="animate-spin" /> {uploading.percent}%</span>}
        <span className="flex ml-auto">
          {button('Undo', Undo2, () => run().undo().run(), false, !on.undo)}
          {button('Redo', Redo2, () => run().redo().run(), false, !on.redo)}
        </span>
      </div>
      {on.table && (
        <div className="flex flex-wrap gap-1.5 pt-1.5 mt-1.5 border-t border-border text-xs font-semibold">
          {([
            ['Add row', () => run().addRowAfter().run()], ['Add column', () => run().addColumnAfter().run()],
            ['Delete row', () => run().deleteRow().run()], ['Delete column', () => run().deleteColumn().run()], ['Delete table', () => run().deleteTable().run()],
          ] as const).map(([label, act]) => (
            <button key={label} type="button" onMouseDown={(e) => e.preventDefault()} onClick={act} className="px-2.5 py-1 rounded-md bg-black/5 hover:bg-black/10">{label}</button>
          ))}
        </div>
      )}
    </div>
  )
}

type LinkTarget = { id: string; slug: string | null; title: string }

/** One box for both kinds of link: a web address, or another page here. */
function LinkPanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const current = editor.getAttributes('link').href as string | undefined
  const [value, setValue] = useState(current ?? '')
  const [results, setResults] = useState<LinkTarget[]>([])
  const query = value.trim()
  const web = /[.:/]/.test(query) && !/\s/.test(query) ? parseUrl(query) : null
  const lookUp = query.length >= 2 && !web && !query.startsWith('/')
  const found = lookUp ? results : []

  useEffect(() => {
    if (!lookUp) return
    const timer = setTimeout(async () => {
      const { data } = await createClient().from('learning_resources').select('id, slug, title').eq('status', 'published')
        .ilike('title', `%${query.replace(/[%_\\]/g, '\\$&')}%`).order('title').limit(6)
      setResults(data ?? [])
    }, 250)
    return () => clearTimeout(timer)
  }, [query, lookUp])

  const apply = (href: string, label: string) => {
    const chain = editor.chain().focus()
    // With nothing selected there is no text to turn into a link, so add some.
    if (editor.state.selection.empty && !current) chain.insertContent({ type: 'text', text: label, marks: [{ type: 'link', attrs: { href } }] }).run()
    else chain.extendMarkRange('link').setLink({ href }).run()
    onClose()
  }

  return (
    <div className="p-3 border-b border-border bg-black/[0.02]">
      <div className="flex gap-2">
        <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} aria-label="Web address or article title"
          placeholder="Paste a web address, or type the title of an article here"
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            if (e.key === 'Enter') { e.preventDefault(); if (web) apply(web, query) }
          }}
          className="flex-1 min-w-0 h-10 px-3 text-base sm:text-sm border border-border rounded-md bg-white" />
        <button type="button" disabled={!web} onClick={() => web && apply(web, query)} className="h-10 px-4 rounded-md bg-navy text-white text-sm font-semibold disabled:opacity-40">Add link</button>
        {current && (
          <button type="button" aria-label="Remove link" title="Remove link" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); onClose() }}
            className="h-10 px-3 rounded-md border border-border bg-white"><Unlink size={16} /></button>
        )}
      </div>
      {found.length > 0 && (
        <ul className="mt-2 rounded-md border border-border bg-white divide-y divide-border">
          {found.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => apply(resourceHref(r), r.title)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-black/5">
                <FileText size={15} className="shrink-0" /> {r.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
