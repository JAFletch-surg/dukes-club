// Turns the text of a custom round-up item into email.
//
// Items are stored as the editor's document rather than as HTML, so nothing an
// admin pastes reaches an inbox as it is: only the blocks below are ever
// written out, in the restricted markup described in digest-template.ts.
//
// Email apps cannot play video or take attachments, so those two blocks are
// links: a still picture to the video, and a name to the file.

import { parseUrl } from '@/lib/calendar-dates'
import { cleanDoc, docLines, safeHref, type DocNode } from '@/lib/learning'
import { BODY_TEXT, CARD_BORDER, COLUMN_WIDTH, FONT, GOLD, LINK, NAVY } from './digest-theme'
import { escapeHtml } from './templates'

/** Blocks added to the editor's own, with the values each one holds. */
export const EMAIL_BLOCKS = {
  /** `width` is the picture's own width in pixels. */
  emailImage: { src: '', alt: '', href: '', width: '' },
  emailVideo: { url: '', title: '', poster: '' },
  emailButton: { label: '', href: '' },
  emailFile: { url: '', name: '' },
} as const
export type EmailBlockName = keyof typeof EMAIL_BLOCKS

const isEmailBlock = (type: string | undefined): type is EmailBlockName => !!type && type in EMAIL_BLOCKS

const attr = (node: DocNode, name: string): string => {
  const value = node.attrs?.[name]
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

/**
 * Read a link as somebody would type it: a web address with or without the
 * https, an email address, or a page on this site such as /members/videos.
 */
export function parseLink(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  if (value.startsWith('/') || /^mailto:/i.test(value)) return safeHref(value)
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(value)) return `mailto:${value}`
  return /\s/.test(value) ? null : parseUrl(value)
}

/** A link that works from an inbox, where there is no current site to be relative to. */
function emailHref(raw: string, siteUrl: string): string | null {
  const href = parseLink(raw)
  return href?.startsWith('/') ? `${siteUrl}${href}` : href
}

const webUrl = (raw: string) => (/^https?:\/\//i.test(raw) ? parseUrl(raw) : null)

export const fileType = (url: string) => /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(url)?.[1].toUpperCase() ?? 'FILE'

/* ── HTML ── */

const text = (size: number, margin: string, extra = '') =>
  `margin:${margin};font-family:${FONT};font-size:${size}px;line-height:1.7;color:${BODY_TEXT};${extra}`

const heading = (size: number) => text(size, '6px 0 8px', `font-weight:700;line-height:1.35;color:${NAVY};`)

/** Outlook ignores margins on tables, so the gap below a block is padding. */
const block = (content: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:4px 0 18px;">${content}</td></tr></table>`

const link = (href: string, content: string, style: string) =>
  `<a href="${escapeHtml(href)}" target="_blank" style="${style}">${content}</a>`

function picture(src: string, alt: string, width: number): string {
  // Styled so that the description reads properly when images are blocked,
  // which is the default in Outlook.
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${width}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;font-family:${FONT};font-size:14px;line-height:1.5;color:${BODY_TEXT};" />`
}

function emailBlockHtml(node: DocNode, siteUrl: string): string {
  const href = emailHref(attr(node, 'href'), siteUrl)

  switch (node.type as EmailBlockName) {
    case 'emailImage': {
      const src = webUrl(attr(node, 'src'))
      if (!src) return ''
      const width = Math.min(COLUMN_WIDTH, Number(attr(node, 'width')) || COLUMN_WIDTH)
      const img = picture(src, attr(node, 'alt'), width)
      return block(href ? link(href, img, 'display:block;text-decoration:none;') : img)
    }
    case 'emailVideo': {
      const url = emailHref(attr(node, 'url'), siteUrl)
      if (!url) return ''
      const title = attr(node, 'title')
      const poster = webUrl(attr(node, 'poster'))
      return block(`
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${NAVY};border-radius:12px;overflow:hidden;">
          ${poster ? `<tr><td style="padding:0;line-height:0;">${link(url, picture(poster, '', COLUMN_WIDTH), 'display:block;')}</td></tr>` : ''}
          <tr><td style="padding:14px 18px;font-family:${FONT};">
            ${link(url, `<span style="color:${GOLD};">&#9654;&#xFE0E;</span>&nbsp; ${title ? `Watch: ${escapeHtml(title)}` : 'Watch the video'}`, 'display:block;font-size:14px;font-weight:700;line-height:1.5;color:#FFFFFF;text-decoration:none;')}
          </td></tr>
        </table>`)
    }
    case 'emailButton': {
      const label = attr(node, 'label')
      if (!href || !label) return ''
      return block(`
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background-color:${GOLD};border-radius:8px;">
          ${link(href, escapeHtml(label), `display:inline-block;padding:13px 28px;font-family:${FONT};font-size:14px;font-weight:700;letter-spacing:0.3px;color:${NAVY};text-decoration:none;`)}
        </td></tr></table>`)
    }
    case 'emailFile': {
      const url = webUrl(attr(node, 'url'))
      if (!url) return ''
      return block(`
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF9F6;border:1px solid ${CARD_BORDER};border-radius:10px;"><tr><td style="padding:12px 16px;font-family:${FONT};">
          <span style="display:inline-block;padding:3px 8px;border-radius:5px;background-color:${NAVY};color:#FFFFFF;font-size:10px;font-weight:700;letter-spacing:0.6px;">${escapeHtml(fileType(url))}</span>&nbsp;
          ${link(url, escapeHtml(attr(node, 'name') || 'Download the file'), `font-size:14px;font-weight:700;color:${NAVY};text-decoration:underline;`)}
        </td></tr></table>`)
    }
  }
}

function textHtml(node: DocNode, siteUrl: string): string {
  let out = escapeHtml(node.text ?? '')
  for (const mark of node.marks ?? []) {
    if (mark.type === 'bold') out = `<strong>${out}</strong>`
    else if (mark.type === 'italic') out = `<em>${out}</em>`
    else if (mark.type === 'underline') out = `<u>${out}</u>`
    else if (mark.type === 'strike') out = `<s>${out}</s>`
    else if (mark.type === 'link') {
      const href = typeof mark.attrs?.href === 'string' ? emailHref(mark.attrs.href, siteUrl) : null
      if (href) out = link(href, out, `color:${LINK};text-decoration:underline;`)
    }
  }
  return out
}

function nodeHtml(node: DocNode, siteUrl: string, tight = false): string {
  if (isEmailBlock(node.type)) return emailBlockHtml(node, siteUrl)

  const children = (childrenTight = false) => (node.content ?? []).map((child) => nodeHtml(child, siteUrl, childrenTight)).join('')
  switch (node.type) {
    case 'text': return textHtml(node, siteUrl)
    case 'hardBreak': return '<br />'
    case 'horizontalRule': return block(`<div style="height:1px;line-height:1px;font-size:1px;background-color:${CARD_BORDER};">&nbsp;</div>`)
    // Blank lines are dropped: the gap between paragraphs is already there.
    case 'paragraph': return node.content?.length ? `<p style="${text(15, tight ? '0' : '0 0 14px')}">${children()}</p>` : ''
    case 'heading': return node.content?.length
      ? node.attrs?.level === 3 ? `<h4 style="${heading(15)}">${children()}</h4>` : `<h3 style="${heading(17)}">${children()}</h3>`
      : ''
    case 'bulletList': return `<ul style="${text(15, tight ? '0' : '0 0 14px', 'padding:0 0 0 22px;')}">${children()}</ul>`
    case 'orderedList': {
      const start = Number(node.attrs?.start)
      return `<ol${start > 1 ? ` start="${start}"` : ''} style="${text(15, tight ? '0' : '0 0 14px', 'padding:0 0 0 22px;')}">${children()}</ol>`
    }
    case 'listItem': return `<li style="margin:0 0 5px;">${children(true)}</li>`
    case 'blockquote': return block(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:12px 18px;border-left:3px solid ${GOLD};background-color:#FFFBF0;font-style:italic;">${children(true)}</td></tr></table>`)
    default: return children()
  }
}

export const bodyHtml = (body: DocNode | null, siteUrl: string): string => {
  const doc = cleanDoc(body)
  return doc ? nodeHtml(doc, siteUrl) : ''
}

/* ── Plain text ── */

/** Text with each link's address after it, where it isn't the text itself. */
function inlineText(node: DocNode, siteUrl: string): string {
  if (node.type === 'hardBreak') return '\n'
  if (node.text === undefined) return (node.content ?? []).map((child) => inlineText(child, siteUrl)).join('')
  const raw = node.marks?.find((mark) => mark.type === 'link')?.attrs?.href
  const href = typeof raw === 'string' ? emailHref(raw, siteUrl)?.replace(/^mailto:/i, '') : null
  return href && href !== node.text ? `${node.text} (${href})` : node.text
}

function nodeLines(node: DocNode, siteUrl: string): string[] {
  const named = (name: string, raw: string) => {
    const href = emailHref(raw, siteUrl)?.replace(/^mailto:/i, '')
    return href ? [`${name}: ${href}`] : []
  }
  switch (node.type) {
    case 'emailImage': {
      const alt = attr(node, 'alt')
      return [...(alt ? [`[Picture: ${alt}]`] : []), ...named('Link', attr(node, 'href'))]
    }
    case 'emailVideo': return named(attr(node, 'title') ? `Watch: ${attr(node, 'title')}` : 'Watch the video', attr(node, 'url'))
    case 'emailButton': return attr(node, 'label') ? named(attr(node, 'label'), attr(node, 'href')) : []
    case 'emailFile': return named(attr(node, 'name') || 'Download the file', attr(node, 'url'))
    case 'horizontalRule': return ['---']
    case 'paragraph':
    case 'heading': {
      const line = inlineText(node, siteUrl).trim()
      return line ? line.split('\n') : []
    }
    case 'bulletList':
    case 'orderedList': {
      const first = Number(node.attrs?.start) || 1
      return (node.content ?? []).flatMap((item, i) => {
        const [line = '', ...rest] = nodeLines(item, siteUrl)
        return [`${node.type === 'orderedList' ? `${first + i}.` : '-'} ${line}`, ...rest.map((l) => `  ${l}`)]
      })
    }
    default: return (node.content ?? []).flatMap((child) => nodeLines(child, siteUrl))
  }
}

/** Blocks separated by a blank line. */
export function bodyText(body: DocNode | null, siteUrl: string): string {
  return (cleanDoc(body)?.content ?? [])
    .map((node) => nodeLines(node, siteUrl).join('\n'))
    .filter(Boolean)
    .join('\n\n')
}

/* ── Checks before publishing ── */

function emailBlocks(node: DocNode | null): DocNode[] {
  if (!node) return []
  return [...(isEmailBlock(node.type) ? [node] : []), ...(node.content ?? []).flatMap(emailBlocks)]
}

export const hasBody = (body: DocNode | null): boolean =>
  docLines(body).length > 0 || emailBlocks(body).length > 0

/** Blocks that would be left out of the email, or lead nowhere. */
export function bodyProblems(body: DocNode | null): string[] {
  const problems = emailBlocks(body).flatMap((node) => {
    if (node.type === 'emailButton') {
      const label = attr(node, 'label')
      if (!label) return ['A button needs some text on it']
      if (!parseLink(attr(node, 'href'))) return [`The button “${label}” needs a web address to go to`]
    }
    if (node.type === 'emailImage' && attr(node, 'href') && !parseLink(attr(node, 'href'))) {
      return ['The link on a picture is not a valid web address']
    }
    return []
  })
  return [...new Set(problems)]
}
