import {
  Bot, FileText, Flame, Grid3x3, Headphones, Image as ImageIcon, Layers, Link2, PlayCircle, Presentation, Ribbon,
  ScanSearch, Shapes, Siren, Target, type LucideIcon,
} from 'lucide-react'
import { parseUrl } from '@/lib/calendar-dates'

/* ── Topics ── */

export type LearningTopic =
  | 'cancer' | 'ibd' | 'proctology' | 'pelvic-floor' | 'emergency' | 'endoscopy' | 'robotics' | 'abdominal-wall' | 'misc'

interface TopicConfig {
  label: string
  description: string
  icon: LucideIcon
  /** The topic's own shade, for solid blocks and tabs. */
  color: string
  /** Text on `color`: white on the darker shades, navy on the rest. */
  onColor: string
  /** Pale version for backgrounds. */
  tint: string
  /** Text on `tint` or white. The lighter shades are too faint to use as text. */
  ink: string
  /** Offered while someone is choosing tags. */
  tags: string[]
}

/** Shades run from the site's navy through its blues to its gold, in the order
 *  the topics are shown. Text pairs all pass WCAG AA.
 *  Keys match the CHECK constraint in supabase/create-learning-resources.sql. */
export const LEARNING_TOPICS: Record<LearningTopic, TopicConfig> = {
  cancer: {
    label: 'Cancer', description: 'Colon, rectal and anal cancer, staging, oncology and advanced disease',
    icon: Ribbon, color: '#0F1F3D', onColor: '#FFFFFF', tint: '#E6EAF2', ink: '#0F1F3D',
    tags: ['Colon cancer', 'Rectal cancer', 'Anal cancer', 'Staging', 'TME', 'Watch and wait', 'Lynch syndrome', 'Polyposis', 'Liver metastases', 'Peritoneal malignancy', 'Neoadjuvant therapy'],
  },
  ibd: {
    label: 'Inflammatory bowel', description: 'Crohn’s disease, ulcerative colitis, pouch surgery and medical therapy',
    icon: Flame, color: '#1A3F78', onColor: '#FFFFFF', tint: '#E4ECF7', ink: '#1A3F78',
    tags: ['Crohn’s disease', 'Ulcerative colitis', 'Ileal pouch', 'Perianal Crohn’s', 'Biologics', 'Stricturoplasty', 'Acute severe colitis', 'Intestinal failure'],
  },
  proctology: {
    label: 'Proctology', description: 'Haemorrhoids, fissure, fistula, pilonidal disease and perianal conditions',
    icon: Target, color: '#0B6BBD', onColor: '#FFFFFF', tint: '#E1F0FC', ink: '#0A5A9F',
    tags: ['Haemorrhoids', 'Anal fissure', 'Anal fistula', 'Perianal abscess', 'Pilonidal disease', 'Pruritus ani', 'AIN'],
  },
  'pelvic-floor': {
    label: 'Pelvic floor', description: 'Prolapse, incontinence, constipation and anorectal physiology',
    icon: Layers, color: '#4C6E9C', onColor: '#FFFFFF', tint: '#DCE6F2', ink: '#38557E',
    tags: ['Rectal prolapse', 'Faecal incontinence', 'Obstructed defaecation', 'Constipation', 'Anorectal physiology', 'Sacral nerve stimulation', 'LARS', 'Rectocele'],
  },
  emergency: {
    label: 'Emergency', description: 'Obstruction, perforation, bleeding, sepsis and trauma',
    icon: Siren, color: '#8CC3EF', onColor: '#0F1F3D', tint: '#E6F3FD', ink: '#0A5A9F',
    tags: ['Large bowel obstruction', 'Small bowel obstruction', 'Volvulus', 'Diverticulitis', 'Perforation', 'Lower GI bleeding', 'Appendicitis', 'Ischaemia', 'Trauma', 'Emergency laparotomy'],
  },
  endoscopy: {
    label: 'Endoscopy', description: 'Colonoscopy, polyps, surveillance and advanced resection',
    icon: ScanSearch, color: '#C3D3E6', onColor: '#0F1F3D', tint: '#E2EAF3', ink: '#38557E',
    tags: ['Colonoscopy', 'Polypectomy', 'EMR', 'ESD', 'Surveillance', 'Bowel cancer screening', 'Polyp classification', 'Colonic stenting'],
  },
  robotics: {
    label: 'Robotics', description: 'Platforms, docking, training pathways and robotic technique',
    icon: Bot, color: '#D6981B', onColor: '#0F1F3D', tint: '#FBEFD5', ink: '#7A5200',
    tags: ['Robotic TME', 'Robotic colectomy', 'Docking', 'Port placement', 'Training pathway', 'Complete mesocolic excision'],
  },
  'abdominal-wall': {
    label: 'Abdominal wall', description: 'Incisional and parastomal hernia, mesh, closure and the open abdomen',
    icon: Grid3x3, color: '#F0B42A', onColor: '#0F1F3D', tint: '#FDF3DA', ink: '#7A5200',
    tags: ['Incisional hernia', 'Parastomal hernia', 'Mesh', 'Component separation', 'Abdominal closure', 'Open abdomen', 'Prehabilitation'],
  },
  misc: {
    label: 'Miscellaneous', description: 'Stomas, anatomy, perioperative care, research methods and everything else',
    icon: Shapes, color: '#F8DE9B', onColor: '#0F1F3D', tint: '#FEF8E7', ink: '#7A5200',
    tags: ['Stoma', 'Anatomy', 'ERAS', 'Anastomotic leak', 'Statistics', 'Consent', 'Viva practice', 'Guidelines'],
  },
}

export const LEARNING_TOPIC_KEYS = Object.keys(LEARNING_TOPICS) as LearningTopic[]

export const isLearningTopic = (value: string | null | undefined): value is LearningTopic =>
  !!value && value in LEARNING_TOPICS

/** Sets the topic's colours for the lr- styles in app/globals.css. */
export const topicStyle = (topic: LearningTopic) => {
  const { color, onColor, tint, ink } = LEARNING_TOPICS[topic]
  return { '--lr': color, '--lr-on': onColor, '--lr-tint': tint, '--lr-ink': ink } as React.CSSProperties
}

/* ── Rows ── */

export type LearningKind = 'article' | 'upload'
export type LearningStatus = 'draft' | 'pending' | 'changes' | 'published' | 'archived' | 'superseded'

/** A node of the stored article. See components/learning/article-body.tsx. */
export interface DocNode {
  type?: string
  text?: string
  attrs?: Record<string, unknown>
  marks?: { type: string; attrs?: Record<string, unknown> }[]
  content?: DocNode[]
}

/** An uploaded file has a `path` in the private bucket; a web link has a `url`. */
export interface LearningAttachment {
  name: string
  path?: string
  type?: string
  size?: number
  url?: string
}

/** A row of `learning_resources`. See supabase/create-learning-resources.sql. */
export interface LearningResource {
  id: string
  slug: string | null
  kind: LearningKind
  topic: LearningTopic
  title: string
  summary: string | null
  tags: string[]
  body: DocNode | null
  attachments: LearningAttachment[]
  status: LearningStatus
  is_featured: boolean
  author_id: string | null
  revises_id: string | null
  base_version: number | null
  edit_note: string | null
  review_note: string | null
  version: number
  submitted_at: string | null
  published_at: string | null
  edited_at: string | null
  status_changed_at: string
  updated_at: string
  author: { full_name: string | null } | null
  last_editor: { full_name: string | null } | null
}

export type LearningCard = Pick<LearningResource,
  'id' | 'slug' | 'kind' | 'topic' | 'title' | 'summary' | 'tags' | 'attachments' | 'is_featured' | 'published_at' | 'edited_at' | 'author'>

const AUTHOR = 'author:profiles!learning_resources_author_id_fkey(full_name)'

export const LEARNING_CARD_COLUMNS =
  `id, slug, kind, topic, title, summary, tags, attachments, is_featured, published_at, edited_at, ${AUTHOR}`

/** Lists of submissions: everything but the article itself. */
export const LEARNING_LIST_COLUMNS =
  `${LEARNING_CARD_COLUMNS}, status, author_id, revises_id, base_version, edit_note, review_note, version, submitted_at, status_changed_at, updated_at`

export type LearningListItem = Omit<LearningResource, 'body' | 'last_editor'>

export const LEARNING_FULL_COLUMNS =
  `${LEARNING_LIST_COLUMNS}, body, last_editor:profiles!learning_resources_last_editor_id_fkey(full_name)`

/** Published pages have readable addresses; anything else opens by id. */
export const resourceHref = (r: Pick<LearningResource, 'id' | 'slug'>) => `/members/learning/${r.slug ?? r.id}`

export const tagHref = (tag: string) => `/members/learning?tag=${encodeURIComponent(tag)}`

export const missingLearningTable = (message: string | null | undefined) =>
  !!message && /could not find (the table|a relationship)|does not exist/i.test(message)

/* ── Formats: what a resource contains, worked out from its files ── */

export type LearningFormat = 'article' | 'video' | 'slides' | 'document' | 'image' | 'audio' | 'link'

export const LEARNING_FORMATS: Record<LearningFormat, { label: string; plural: string; icon: LucideIcon }> = {
  article: { label: 'Article', plural: 'Articles', icon: FileText },
  video: { label: 'Video', plural: 'Videos', icon: PlayCircle },
  slides: { label: 'Slides', plural: 'Slides', icon: Presentation },
  document: { label: 'Document', plural: 'Documents', icon: FileText },
  image: { label: 'Image', plural: 'Images', icon: ImageIcon },
  audio: { label: 'Audio', plural: 'Audio', icon: Headphones },
  link: { label: 'Web link', plural: 'Web links', icon: Link2 },
}

export function attachmentFormat(a: LearningAttachment): LearningFormat {
  if (a.url) return videoEmbedUrl(a.url) ? 'video' : 'link'
  const type = a.type ?? ''
  if (type.startsWith('video/')) return 'video'
  if (type.startsWith('audio/')) return 'audio'
  if (type.startsWith('image/')) return 'image'
  if (/powerpoint|presentation/.test(type)) return 'slides'
  return 'document'
}

export function resourceFormats(r: Pick<LearningResource, 'kind' | 'attachments'>): LearningFormat[] {
  const formats = r.attachments.map(attachmentFormat)
  return [...new Set(r.kind === 'article' ? ['article' as const, ...formats] : formats)]
}

/** The player address for a YouTube or Vimeo link, or null for anything else. */
export function videoEmbedUrl(raw: string): string | null {
  let url: URL
  try { url = new URL(raw) } catch { return null }
  const host = url.hostname.replace(/^(www|m)\./, '')
  if (host === 'youtube.com' || host === 'youtu.be') {
    const id = host === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') ?? /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url.pathname)?.[1]
    return id && /^[\w-]{6,}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    // Unlisted videos carry a second part: vimeo.com/123456/abcdef
    const m = /^\/(?:video\/)?(\d+)(?:\/(\w+))?/.exec(url.pathname)
    const hash = m?.[2] ?? url.searchParams.get('h')
    return m ? `https://player.vimeo.com/video/${m[1]}${hash && /^\w+$/.test(hash) ? `?h=${hash}` : ''}` : null
  }
  return null
}

/* ── Article helpers ── */

/** A link that is safe to render: this site, the web, or an email address. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const href = value.trim()
  if (/^\/(?![/\\])/.test(href) || /^#/.test(href)) return href
  try {
    return /^(https?|mailto):$/.test(new URL(href).protocol) ? href : null
  } catch { return null }
}

/* Members can write to the table without going through the form, so stored
   JSON is put into the expected shape as it is read. Without this, one
   malformed submission could stop its own review page from opening. */

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

export function cleanDoc(raw: unknown): DocNode | null {
  if (!isObject(raw)) return null
  return {
    type: String(raw.type),
    ...(typeof raw.text === 'string' && { text: raw.text }),
    ...(isObject(raw.attrs) && { attrs: raw.attrs }),
    ...(Array.isArray(raw.marks) && { marks: raw.marks.filter(isObject) as DocNode['marks'] }),
    ...(Array.isArray(raw.content) && { content: raw.content.map(cleanDoc).filter((n) => n !== null) }),
  }
}

export function cleanAttachments(raw: unknown): LearningAttachment[] {
  if (!Array.isArray(raw)) return []
  const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined)
  return raw.filter(isObject).flatMap((a) => {
    const path = text(a.path), url = text(a.url)
    if (!path && !url) return []
    return { name: text(a.name) ?? 'Untitled', ...(path ? { path } : { url }), type: text(a.type), size: typeof a.size === 'number' ? a.size : undefined }
  })
}

export const nodeText = (node: DocNode): string =>
  node.text ?? (node.type === 'hardBreak' ? ' ' : (node.content ?? []).map(nodeText).join(''))

/** One line of text per block, used to compare two versions of an article. */
export function docLines(node: DocNode | null | undefined): string[] {
  if (!node) return []
  if (node.type === 'paragraph' || node.type === 'heading') {
    const text = nodeText(node).trim()
    return text ? [text] : []
  }
  if (node.type === 'figure') return [`[Image${node.attrs?.caption ? `: ${node.attrs.caption}` : ''}]`]
  if (node.type === 'tableRow') return [(node.content ?? []).map((c) => nodeText(c).trim()).join(' | ')]
  return (node.content ?? []).flatMap(docLines)
}

export interface DocHeading { id: string; text: string; level: number }

/** Headings with the anchors that ArticleBody gives them, in order. */
export function docHeadings(doc: DocNode | null | undefined): DocHeading[] {
  return (doc?.content ?? [])
    .filter((n) => n.type === 'heading')
    .map((n, i) => ({ id: `section-${i + 1}`, text: nodeText(n).trim(), level: n.attrs?.level === 3 ? 3 : 2 }))
    .filter((h) => h.text)
}

/** Every bucket path in a resource: its files and the pictures in its text. */
export function resourcePaths(r: { body: DocNode | null; attachments: LearningAttachment[] }): string[] {
  const inBody = (n: DocNode): string[] => [
    ...(typeof n.attrs?.path === 'string' ? [n.attrs.path] : []),
    ...(n.content ?? []).flatMap(inBody),
  ]
  return [...r.attachments.flatMap((a) => a.path ?? []), ...(r.body ? inBody(r.body) : [])]
}

export interface DiffLine { type: 'same' | 'added' | 'removed'; text: string }

/** Line-by-line comparison (longest common subsequence). */
export function diffLines(before: string[], after: string[]): DiffLine[] {
  const lcs = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0))
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      lcs[i][j] = before[i] === after[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }
  const out: DiffLine[] = []
  let i = 0, j = 0
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) { out.push({ type: 'same', text: before[i++] }); j++ }
    else if (i < before.length && (j >= after.length || lcs[i + 1][j] >= lcs[i][j + 1])) out.push({ type: 'removed', text: before[i++] })
    else out.push({ type: 'added', text: after[j++] })
  }
  return out
}

/* ── Contribution form ── */

export interface LearningForm {
  kind: LearningKind
  topic: LearningTopic | ''
  title: string
  summary: string
  tags: string[]
  body: DocNode | null
  attachments: LearningAttachment[]
  edit_note: string
}

export const EMPTY_LEARNING_FORM: LearningForm = {
  kind: 'article', topic: '', title: '', summary: '', tags: [], body: null, attachments: [], edit_note: '',
}

export const MAX_TAGS = 8

/** Reuse the spelling of a tag that already exists, so "eras" joins "ERAS". */
export function addTag(tags: string[], raw: string, known: string[]): string[] {
  const tag = raw.replace(/[,#]/g, ' ').replace(/\s+/g, ' ').replace(/'/g, '’').trim().slice(0, 40)
  const same = (t: string) => t.toLowerCase() === tag.toLowerCase()
  if (!tag || tags.length >= MAX_TAGS || tags.some(same)) return tags
  return [...tags, known.find(same) ?? tag]
}

/** A draft needs a title and topic; the rest is only required to submit. */
export function validateLearningForm(form: LearningForm, submitting: boolean): string[] {
  const errors: string[] = []
  if (!form.title.trim()) errors.push('Add a title')
  if (!form.topic) errors.push('Choose a topic')
  if (submitting && form.kind === 'article' && docLines(form.body).length === 0) errors.push('Write the article before submitting it')
  if (submitting && form.kind === 'upload' && form.attachments.length === 0) errors.push('Add at least one file or video link')
  return errors
}

/** The editor keeps an empty line at the end to type into; don't store it. */
function trimDoc(doc: DocNode | null): DocNode | null {
  if (docLines(doc).length === 0) return null
  const content = [...(doc?.content ?? [])]
  while (content.length > 0 && content[content.length - 1].type === 'paragraph' && !content[content.length - 1].content?.length) content.pop()
  return { ...doc, content }
}

export const learningPayload = (form: LearningForm) => ({
  kind: form.kind,
  topic: form.topic,
  title: form.title.trim(),
  summary: form.summary.trim() || null,
  tags: form.tags,
  body: trimDoc(form.body),
  attachments: form.attachments,
  edit_note: form.edit_note.trim() || null,
})

export function linkAttachment(raw: string): LearningAttachment | null {
  const url = raw.trim() ? parseUrl(raw) : null
  if (!url) return null
  const host = new URL(url).hostname.replace(/^www\./, '')
  return { url, name: videoEmbedUrl(url) ? (host.includes('vimeo') ? 'Vimeo video' : 'YouTube video') : host }
}

/* ── Formatting ── */

export const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' }) : ''

export const formatSize = (bytes: number | undefined) =>
  !bytes ? '' : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
