import { Fragment } from 'react'
import Link from 'next/link'
import { safeHref, type DocNode } from '@/lib/learning'

/**
 * Renders a stored article. Articles are written by members, so nothing here
 * goes through innerHTML: each known node becomes a React element, and
 * anything unknown is dropped but keeps its text.
 */
export function ArticleBody({ doc, urls }: {
  doc: DocNode
  /** Signed links for the article's pictures, by bucket path. */
  urls: Record<string, string | null>
}) {
  let headings = 0
  return (
    <div className="lr-body">
      {(doc.content ?? []).map((node, i) => {
        // Anchors must match docHeadings(), which builds the contents list.
        if (node.type === 'heading') {
          const Tag = node.attrs?.level === 3 ? 'h3' : 'h2'
          return <Tag key={i} id={`section-${++headings}`}>{children(node, urls)}</Tag>
        }
        return <Node key={i} node={node} urls={urls} />
      })}
    </div>
  )
}

type Urls = Record<string, string | null>

const children = (node: DocNode, urls: Urls) => (node.content ?? []).map((n, i) => <Node key={i} node={n} urls={urls} />)

/** Attributes that only matter above 1: list start, column and row spans. */
const above1 = (value: unknown) => (typeof value === 'number' && value > 1 ? value : undefined)

function Node({ node, urls }: { node: DocNode; urls: Urls }) {
  switch (node.type) {
    case 'text': return <Text node={node} />
    case 'paragraph': return <p>{children(node, urls)}</p>
    case 'heading': return node.attrs?.level === 3 ? <h3>{children(node, urls)}</h3> : <h2>{children(node, urls)}</h2>
    case 'bulletList': return <ul>{children(node, urls)}</ul>
    case 'orderedList': return <ol start={above1(node.attrs?.start)}>{children(node, urls)}</ol>
    case 'listItem': return <li>{children(node, urls)}</li>
    case 'blockquote': return <blockquote>{children(node, urls)}</blockquote>
    case 'callout': return <aside className="lr-callout">{children(node, urls)}</aside>
    case 'horizontalRule': return <hr />
    case 'hardBreak': return <br />
    case 'table': return <div className="lr-table"><table><tbody>{children(node, urls)}</tbody></table></div>
    case 'tableRow': return <tr>{children(node, urls)}</tr>
    case 'tableHeader': return <th colSpan={above1(node.attrs?.colspan)} rowSpan={above1(node.attrs?.rowspan)}>{children(node, urls)}</th>
    case 'tableCell': return <td colSpan={above1(node.attrs?.colspan)} rowSpan={above1(node.attrs?.rowspan)}>{children(node, urls)}</td>
    case 'figure': {
      const url = typeof node.attrs?.path === 'string' ? urls[node.attrs.path] : null
      const caption = typeof node.attrs?.caption === 'string' ? node.attrs.caption : ''
      return (
        <figure>
          {url
            ? <a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt={caption} loading="lazy" /></a>
            : <div className="lr-missing">{url === null ? 'This image could not be loaded' : ''}</div>}
          {caption && <figcaption>{caption}</figcaption>}
        </figure>
      )
    }
    default: return <>{children(node, urls)}</>
  }
}

function Text({ node }: { node: DocNode }) {
  let out: React.ReactNode = node.text ?? ''
  for (const mark of node.marks ?? []) {
    if (mark.type === 'bold') out = <strong>{out}</strong>
    else if (mark.type === 'italic') out = <em>{out}</em>
    else if (mark.type === 'underline') out = <u>{out}</u>
    else if (mark.type === 'strike') out = <s>{out}</s>
    else if (mark.type === 'link') {
      const href = safeHref(mark.attrs?.href)
      if (href) {
        out = href.startsWith('/')
          ? <Link href={href}>{out}</Link>
          : <a href={href} target="_blank" rel="noopener noreferrer">{out}</a>
      }
    }
  }
  return <Fragment>{out}</Fragment>
}
