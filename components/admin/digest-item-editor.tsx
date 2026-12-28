'use client'

import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { Placeholder } from '@tiptap/extensions'
import {
  EditorContent, Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes, useEditor, useEditorState,
  type Editor, type JSONContent, type NodeViewProps,
} from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import {
  Bold, FileUp, ImagePlus, Italic, Link2, List, ListOrdered, Loader, Minus, Play, Quote, Redo2, SquareMousePointer,
  Trash2, Undo2, Unlink, Video,
} from 'lucide-react'
import { EMAIL_BLOCKS, fileType, parseLink, type EmailBlockName } from '@/lib/emails/digest-body'
import { lookUpVideo, prepareEmailImage } from '@/lib/email-media'
import { safeHref, type DocNode } from '@/lib/learning'
import { useFileUpload } from '@/lib/use-file-upload'

// The writing box for a custom round-up item. Everything it can produce has a
// matching case in lib/emails/digest-body.ts, which is what draws the email.

const MAX_FILE_BYTES = 10 * 1024 * 1024
const DOCUMENTS = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx'

type UploadKind = 'images' | 'documents'
type Upload = (file: File, kind: UploadKind) => Promise<{ url: string; width: number } | null>
const UploadContext = createContext<Upload>(async () => null)

/* ── Blocks ── */

function Field({ label, value, onChange, placeholder, link }: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  /** Check that it can be used as a link. */
  link?: boolean
}) {
  const id = useId()
  const wrong = !!link && !!value.trim() && !parseLink(value)
  return (
    <div>
      <label htmlFor={id} className="block mb-1 text-[12px] font-semibold text-[#504F58]">{label}</label>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-invalid={wrong} aria-describedby={wrong ? `${id}-wrong` : undefined}
        className={`block w-full h-9 px-3 text-sm text-black border rounded-md bg-white outline-none focus:border-navy ${wrong ? 'border-red-500' : 'border-[#D1D1D6]'}`} />
      {wrong && <p id={`${id}-wrong`} className="mt-1 text-[12px] text-red-700">This is not a web address or an email address</p>}
    </div>
  )
}

function Block({ label, selected, onRemove, look, children }: {
  label: string
  selected: boolean
  onRemove: () => void
  /** The block roughly as it will appear in the email. */
  look: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <NodeViewWrapper className={`de-block ${selected ? 'de-selected' : ''}`}>
      <div className="p-3">{look}</div>
      <div className="flex items-start gap-2 p-3 border-t border-[#E4E4E8] bg-[#FAFAFA]">
        <div className="flex-1 min-w-0 grid gap-2.5 sm:grid-cols-2">{children}</div>
        <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} title={`Remove ${label}`}
          className="mt-5 p-2 text-[#777] hover:text-red-700"><Trash2 size={16} /></button>
      </div>
    </NodeViewWrapper>
  )
}

const LINK_HINT = 'https://… or /members/videos'

function ImageView({ node: { attrs }, updateAttributes, deleteNode, selected }: NodeViewProps) {
  return (
    <Block label="picture" selected={selected} onRemove={deleteNode}
      look={<img src={attrs.src} alt="" className="max-w-full h-auto" />}>
      <Field label="Description" value={attrs.alt} onChange={(alt) => updateAttributes({ alt })} placeholder="What it shows, if pictures are blocked" />
      <Field label="Link (optional)" value={attrs.href} onChange={(href) => updateAttributes({ href })} placeholder={LINK_HINT} link />
    </Block>
  )
}

function VideoView({ node: { attrs }, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const upload = useContext(UploadContext)
  const fileRef = useRef<HTMLInputElement>(null)
  const changePicture = async (file: File | undefined) => {
    const sent = file && await upload(file, 'images')
    if (sent) updateAttributes({ poster: sent.url })
  }
  return (
    <Block label="video" selected={selected} onRemove={deleteNode}
      look={
        <div className="rounded-xl overflow-hidden bg-navy text-white">
          {attrs.poster && <img src={attrs.poster} alt="" className="w-full h-auto" />}
          <p className="flex items-center gap-2 px-4 py-3 text-sm font-bold">
            <Play size={14} className="shrink-0 text-gold fill-gold" /> {attrs.title ? `Watch: ${attrs.title}` : 'Watch the video'}
          </p>
        </div>
      }>
      <Field label="Title" value={attrs.title} onChange={(title) => updateAttributes({ title })} placeholder="What the video is about" />
      <div className="text-[12px] font-semibold text-[#504F58]">
        Picture
        <button type="button" onClick={() => fileRef.current?.click()}
          className="mt-1 block w-full h-9 px-3 rounded-md border border-[#D1D1D6] bg-white text-sm text-left font-normal text-black hover:bg-[#F5F5F7]">
          {attrs.poster ? 'Use a different picture' : 'Add a picture'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; changePicture(file) }} />
      </div>
      <p className="sm:col-span-2 text-[12px] text-[#777] truncate">Opens {attrs.url}</p>
    </Block>
  )
}

function ButtonView({ node: { attrs }, updateAttributes, deleteNode, selected }: NodeViewProps) {
  return (
    <Block label="button" selected={selected} onRemove={deleteNode}
      look={<span className="inline-block px-6 py-3 rounded-lg bg-[#E5A718] text-sm font-bold text-navy">{attrs.label || 'Button'}</span>}>
      <Field label="Button text" value={attrs.label} onChange={(label) => updateAttributes({ label })} placeholder="e.g. Book your place" />
      <Field label="Link" value={attrs.href} onChange={(href) => updateAttributes({ href })} placeholder={LINK_HINT} link />
    </Block>
  )
}

function FileView({ node: { attrs }, updateAttributes, deleteNode, selected }: NodeViewProps) {
  return (
    <Block label="file" selected={selected} onRemove={deleteNode}
      look={
        <p className="flex items-center gap-2.5 px-4 py-3 rounded-[10px] border border-[#E8E6E1] bg-[#FAF9F6] text-sm font-bold text-navy">
          <span className="px-2 py-0.5 rounded bg-navy text-white text-[10px]">{fileType(attrs.url)}</span>
          <span className="underline">{attrs.name || 'Download the file'}</span>
        </p>
      }>
      <Field label="Name" value={attrs.name} onChange={(name) => updateAttributes({ name })} placeholder="e.g. Course programme" />
    </Block>
  )
}

/** A block that holds a few named values, all kept as text. */
const emailBlock = (name: EmailBlockName, View: (props: NodeViewProps) => React.ReactNode) => Node.create({
  name,
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => Object.fromEntries(Object.entries(EMAIL_BLOCKS[name]).map(([key, initial]) => [key, {
    default: initial,
    parseHTML: (el: HTMLElement) => el.getAttribute(`data-${key}`) ?? initial,
    renderHTML: (attrs: Record<string, string>) => ({ [`data-${key}`]: attrs[key] }),
  }])),
  parseHTML: () => [{ tag: `div[data-email-block="${name}"]` }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes({ 'data-email-block': name }, HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(View),
})

const EXTENSIONS = [
  StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false, link: { openOnClick: false, defaultProtocol: 'https', isAllowedUri: (url) => !!safeHref(url) } }),
  Placeholder.configure({ placeholder: 'Start writing, or paste from Word…' }),
  emailBlock('emailImage', ImageView),
  emailBlock('emailVideo', VideoView),
  emailBlock('emailButton', ButtonView),
  emailBlock('emailFile', FileView),
]

/** Only two heading levels are used, so pasted ones are mapped. */
const mapHeadings = (html: string) =>
  html.replace(/<(\/?)h1\b/gi, '<$1h2').replace(/<(\/?)h[4-6]\b/gi, '<$1h3')

const readableName = (fileName: string) => fileName.replace(/\.[^.]+$/, '').replace(/[._-]+/g, ' ').trim()

export default function DigestItemEditor({ initial, onChange, onBusy }: {
  /** Read once. Remount with a new key to load different text. */
  initial: DocNode | null
  onChange: (doc: DocNode) => void
  onBusy: (busy: boolean) => void
}) {
  const [panel, setPanel] = useState<'link' | 'video' | null>(null)
  const [uploading, setUploading] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const { upload, error: uploadError } = useFileUpload()
  const imageRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // The editor keeps its first options, so its callbacks reach these by ref.
  const latest = useRef<{ onChange: (doc: DocNode) => void; addFiles?: (files: File[], kind: UploadKind) => void }>({ onChange })

  const editor = useEditor({
    immediatelyRender: false,
    extensions: EXTENSIONS,
    content: initial as JSONContent | null,
    onUpdate: ({ editor }) => latest.current.onChange(editor.getJSON() as DocNode),
    editorProps: {
      attributes: { class: 'lr-body lr-editing de-body', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Item text' },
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
    if (images.length > 0) latest.current.addFiles?.(images, 'images')
    return images.length > 0
  }

  const send: Upload = async (file, kind) => {
    setProblem(null)
    setUploading(true)
    onBusy(true)
    try {
      const ready = kind === 'images' ? await prepareEmailImage(file) : { file, width: 0 }
      if (ready.file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is over 10 MB.`)
      const url = await upload(ready.file, `newsletter/${kind}`)
      return url ? { url, width: ready.width } : null
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'The file did not upload')
      return null
    } finally {
      setUploading(false)
      onBusy(false)
    }
  }

  const insert = (type: EmailBlockName, attrs: Record<string, string>) =>
    editor?.chain().focus().insertContent({ type, attrs }).run()

  const addFiles = async (files: File[], kind: UploadKind) => {
    for (const file of files) {
      const sent = await send(file, kind)
      if (!sent) continue
      if (kind === 'images') insert('emailImage', { src: sent.url, width: String(sent.width) })
      else insert('emailFile', { url: sent.url, name: readableName(file.name) })
    }
  }
  useEffect(() => { latest.current = { onChange, addFiles } })

  if (!editor) return <div className="h-[420px] rounded-xl border border-[#D1D1D6] bg-white" />

  const picker = (ref: React.RefObject<HTMLInputElement | null>, accept: string, kind: UploadKind) => (
    <input ref={ref} type="file" accept={accept} multiple hidden
      onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; addFiles(files, kind) }} />
  )
  const message = problem || uploadError

  return (
    <UploadContext.Provider value={send}>
      <div className="rounded-xl border border-[#D1D1D6] bg-white">
        <Toolbar editor={editor} panel={panel} uploading={uploading}
          onPanel={(next) => setPanel((current) => (current === next ? null : next))}
          onImage={() => imageRef.current?.click()} onFile={() => fileRef.current?.click()}
          onButton={() => insert('emailButton', {})} />
        {panel === 'link' && <LinkPanel editor={editor} onClose={() => setPanel(null)} />}
        {panel === 'video' && <VideoPanel onAdd={(attrs) => { insert('emailVideo', attrs); setPanel(null) }} onClose={() => setPanel(null)} />}
        {message && <p role="alert" className="px-4 py-2 text-sm text-red-700 bg-red-50">{message}</p>}
        <EditorContent editor={editor} />
        {picker(imageRef, 'image/*', 'images')}
        {picker(fileRef, DOCUMENTS, 'documents')}
      </div>
    </UploadContext.Provider>
  )
}

/* ── Toolbar ── */

function Toolbar({ editor, panel, uploading, onPanel, onImage, onFile, onButton }: {
  editor: Editor
  panel: 'link' | 'video' | null
  uploading: boolean
  onPanel: (panel: 'link' | 'video') => void
  onImage: () => void
  onFile: () => void
  onButton: () => void
}) {
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }), bold: e.isActive('bold'), italic: e.isActive('italic'),
      bullets: e.isActive('bulletList'), numbers: e.isActive('orderedList'), quote: e.isActive('blockquote'), link: e.isActive('link'),
      undo: e.can().undo(), redo: e.can().redo(),
    }),
  })
  const run = () => editor.chain().focus()

  const button = (label: string, Icon: typeof Bold | null, onClick: () => void, active = false, disabled = false, text?: string) => (
    <button key={label} type="button" onClick={onClick} disabled={disabled} aria-pressed={active} title={label} aria-label={label}
      // Keep the selection in the text while a button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      className={`h-9 min-w-8 px-[7px] inline-flex items-center justify-center gap-1.5 rounded-md text-[13px] font-semibold disabled:opacity-30 ${active ? 'bg-navy text-white' : 'text-[#181820] hover:bg-black/5'}`}>
      {Icon && <Icon size={17} />}{text && <span className={Icon ? 'hidden sm:inline' : ''}>{text}</span>}
    </button>
  )
  const rule = <span className="w-px self-stretch my-1.5 mx-0.5 bg-[#D1D1D6]" />

  return (
    <div role="toolbar" aria-label="Formatting" className="sticky -top-5 z-10 bg-white border-b border-[#D1D1D6] rounded-t-xl px-2 py-1.5 flex flex-wrap items-center gap-0.5">
      {button('Heading', null, () => run().toggleHeading({ level: 2 }).run(), on.h2, false, 'Heading')}
      {button('Subheading', null, () => run().toggleHeading({ level: 3 }).run(), on.h3, false, 'Subheading')}
      {rule}
      {button('Bold', Bold, () => run().toggleBold().run(), on.bold)}
      {button('Italic', Italic, () => run().toggleItalic().run(), on.italic)}
      {button('Bullet list', List, () => run().toggleBulletList().run(), on.bullets)}
      {button('Numbered list', ListOrdered, () => run().toggleOrderedList().run(), on.numbers)}
      {button('Quote', Quote, () => run().toggleBlockquote().run(), on.quote)}
      {button('Dividing line', Minus, () => run().setHorizontalRule().run())}
      {rule}
      {button('Link', Link2, () => onPanel('link'), panel === 'link' || on.link, false, 'Link')}
      {button('Picture', ImagePlus, onImage, false, uploading, 'Picture')}
      {button('Video', Video, () => onPanel('video'), panel === 'video', false, 'Video')}
      {button('Button', SquareMousePointer, onButton, false, false, 'Button')}
      {button('File', FileUp, onFile, false, uploading, 'File')}
      {uploading && <span role="status" className="inline-flex items-center gap-1.5 text-xs font-medium px-1"><Loader size={13} className="animate-spin" /> Uploading</span>}
      <span className="flex ml-auto">
        {button('Undo', Undo2, () => run().undo().run(), false, !on.undo)}
        {button('Redo', Redo2, () => run().redo().run(), false, !on.redo)}
      </span>
    </div>
  )
}

/** One box under the toolbar for typing an address into. */
function AddressPanel({ initial = '', label, placeholder, action, busy, onApply, onClose, children }: {
  initial?: string
  label: string
  placeholder: string
  action: string
  busy?: boolean
  onApply: (href: string, typed: string) => void
  onClose: () => void
  children?: React.ReactNode
}) {
  const [value, setValue] = useState(initial)
  const href = parseLink(value)
  return (
    // Tells the dialog around the editor that Escape is for this box.
    <div data-own-escape className="flex gap-2 p-3 border-b border-[#D1D1D6] bg-[#FAFAFA]">
      <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} aria-label={label} placeholder={placeholder}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          if (e.key === 'Enter') { e.preventDefault(); if (href && !busy) onApply(href, value.trim()) }
        }}
        className="flex-1 min-w-0 h-10 px-3 text-base sm:text-sm border border-[#D1D1D6] rounded-md bg-white" />
      <button type="button" disabled={!href || busy} onClick={() => href && onApply(href, value.trim())}
        className="h-10 px-4 inline-flex items-center gap-2 rounded-md bg-navy text-white text-sm font-semibold disabled:opacity-40">
        {busy && <Loader size={14} className="animate-spin" />}{action}
      </button>
      {children}
    </div>
  )
}

function LinkPanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const current = editor.getAttributes('link').href as string | undefined
  const apply = (href: string, typed: string) => {
    const chain = editor.chain().focus()
    // With nothing selected there is no text to turn into a link, so add some.
    if (editor.state.selection.empty && !current) chain.insertContent({ type: 'text', text: typed, marks: [{ type: 'link', attrs: { href } }] }).run()
    else chain.extendMarkRange('link').setLink({ href }).run()
    onClose()
  }
  return (
    <AddressPanel initial={current?.replace(/^mailto:/i, '')} label="Web or email address" action="Add link"
      placeholder="A web address, an email address, or a page here such as /events" onApply={apply} onClose={onClose}>
      {current && (
        <button type="button" aria-label="Remove link" title="Remove link" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); onClose() }}
          className="h-10 px-3 rounded-md border border-[#D1D1D6] bg-white"><Unlink size={16} /></button>
      )}
    </AddressPanel>
  )
}

function VideoPanel({ onAdd, onClose }: { onAdd: (attrs: Record<string, string>) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const add = async (url: string) => {
    setBusy(true)
    onAdd({ url, ...(await lookUpVideo(url)) })
  }
  return (
    <AddressPanel label="Video address" action="Add video" busy={busy} onApply={add} onClose={onClose}
      placeholder="A YouTube or Vimeo link, or a video in our library: /members/videos?v=…" />
  )
}
