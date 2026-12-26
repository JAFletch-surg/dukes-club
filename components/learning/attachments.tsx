import { Download, ExternalLink } from 'lucide-react'
import { LEARNING_FORMATS, attachmentFormat, formatSize, safeHref, videoEmbedUrl, type LearningAttachment } from '@/lib/learning'
import { downloadUrl } from '@/lib/learning-files'

/** Everything attached to a resource, played or shown on the page where possible. */
export function Attachments({ items, urls, ready }: {
  items: LearningAttachment[]
  urls: Record<string, string | null>
  ready: boolean
}) {
  return <div className="space-y-5">{items.map((a, i) => <Attachment key={a.path ?? a.url ?? i} item={a} url={a.path ? urls[a.path] ?? null : null} ready={ready} />)}</div>
}

function Attachment({ item, url, ready }: { item: LearningAttachment; url: string | null; ready: boolean }) {
  const format = attachmentFormat(item)
  const embed = item.url ? videoEmbedUrl(item.url) : null
  const link = safeHref(item.url)

  if (embed) {
    return (
      <iframe src={embed} title={item.name} loading="lazy" allowFullScreen allow="fullscreen; picture-in-picture; encrypted-media"
        className="w-full aspect-video rounded-lg bg-black" />
    )
  }

  const isPdf = item.type === 'application/pdf'
  const { icon: Icon, label } = LEARNING_FORMATS[format]
  return (
    <div className="rounded-lg border border-border overflow-hidden bg-white">
      {url && (
        format === 'video' ? <video src={url} controls preload="metadata" playsInline className="w-full max-h-[70vh] bg-black" />
        : format === 'audio' ? <audio src={url} controls preload="metadata" className="w-full p-3" />
        : format === 'image' ? <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={item.name} loading="lazy" className="max-h-[70vh] max-w-full mx-auto" /></a>
        // Phones show only the first page of an embedded PDF, so they just get the Open button.
        : isPdf && <iframe src={url} title={item.name} className="hidden md:block w-full h-[75vh]" />
      )}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-3.5 py-3">
        <Icon size={20} className="shrink-0 text-[var(--lr-ink)]" />
        <div className="flex-1 min-w-[140px]">
          <p className="text-sm font-semibold break-words">{item.name}</p>
          <p className="text-xs text-foreground/70">{[label, formatSize(item.size)].filter(Boolean).join(', ')}</p>
        </div>
        {link ? <a href={link} target="_blank" rel="noopener noreferrer" className="lr-button"><ExternalLink size={15} /> Open</a>
        : url ? (
          <div className="flex flex-wrap gap-2">
            {isPdf && <a href={url} target="_blank" rel="noopener noreferrer" className="lr-button"><ExternalLink size={15} /> Open</a>}
            <a href={downloadUrl(url, item)} className="lr-button lr-button-quiet"><Download size={15} /> Download</a>
          </div>
        ) : <span className="text-sm">{ready ? 'This file could not be opened' : 'Loading…'}</span>}
      </div>
    </div>
  )
}
