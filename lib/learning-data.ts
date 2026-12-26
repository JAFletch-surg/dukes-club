'use client'

import { authedFetch } from '@/lib/authed-fetch'
import {
  LEARNING_CARD_COLUMNS, LEARNING_FULL_COLUMNS, cleanAttachments, cleanDoc, resourcePaths,
  type LearningCard, type LearningListItem, type LearningResource,
} from '@/lib/learning'
import { removeUnusedFiles } from '@/lib/learning-files'
import { createClient } from '@/lib/supabase/client'

/* Queries shared by the learning pages. The access policies decide what each
   caller may read or change; see supabase/create-learning-resources.sql. */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function loadPublishedCards(): Promise<LearningCard[]> {
  const { data, error } = await createClient().from('learning_resources').select(LEARNING_CARD_COLUMNS)
    .eq('status', 'published').order('published_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data as unknown as LearningCard[]).map((c) => ({ ...c, attachments: cleanAttachments(c.attachments) }))
}

/** Published pages are looked up by slug, everything else by id. */
export async function loadResource(slugOrId: string): Promise<LearningResource | null> {
  const { data, error } = await createClient().from('learning_resources').select(LEARNING_FULL_COLUMNS)
    .eq(UUID.test(slugOrId) ? 'id' : 'slug', slugOrId).maybeSingle()
  if (error) throw new Error(error.message)
  const row = data as unknown as LearningResource | null
  return row && { ...row, body: cleanDoc(row.body), attachments: cleanAttachments(row.attachments) }
}

/** Best matches first. `snippet` has matches in [[ ]], or is null when only the title or tags matched. */
export async function searchLearning(q: string): Promise<{ id: string; snippet: string | null }[]> {
  const { data, error } = await createClient().rpc('search_learning_resources', { q })
  if (error) throw new Error(error.message)
  return data ?? []
}

/** Tags already in use, most common first. */
export function countTags(cards: Pick<LearningCard, 'tags'>[]): [string, number][] {
  const counts = new Map<string, number>()
  for (const tag of cards.flatMap((c) => c.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

/** Emails whoever needs to know about a submission or a decision. The route
 *  works out who from the row, and a failed email never blocks the action. */
export function notifyLearning(id: string): void {
  authedFetch('/api/learning/notify', { method: 'POST', body: JSON.stringify({ id }) })
    .then((r) => { if (!r.ok) console.error('[Learning] notification failed:', r.status) })
    .catch((err) => console.error('[Learning] notification failed:', err))
}

/* ── Admin actions ── */

type Reviewable = Pick<LearningListItem, 'id' | 'version'>

/** Publish, merge an edit, put back or restore. Returns the live page's slug. */
export async function publishResource({ id, version }: Reviewable): Promise<string> {
  const { data, error } = await createClient().rpc('publish_learning_resource', { p_id: id, p_version: version })
  if (error) throw new Error(error.message)
  notifyLearning(id)
  return data as string
}

export async function sendBackResource(id: string, note: string): Promise<void> {
  const { error } = await createClient().from('learning_resources').update({ status: 'changes', review_note: note.trim() }).eq('id', id)
  if (error) throw new Error(error.message)
  notifyLearning(id)
}

/** Delete a resource, then any of its files that nothing else uses. */
export async function deleteResource(id: string): Promise<void> {
  const supabase = createClient()
  // Suggested edits and earlier versions go with it, and so do their files.
  const { data: rows } = await supabase.from('learning_resources').select('body, attachments').or(`id.eq.${id},revises_id.eq.${id}`)
  const { data, error } = await supabase.from('learning_resources').delete().eq('id', id).select('id')
  if (error) throw new Error(error.message)
  if (!data?.length) throw new Error('This can no longer be deleted. Reload the page to see its current state.')
  await removeUnusedFiles([...new Set((rows ?? []).flatMap((r) => resourcePaths({ body: cleanDoc(r.body), attachments: cleanAttachments(r.attachments) })))])
}
