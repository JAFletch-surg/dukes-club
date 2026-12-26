'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { LearningAttachment } from '@/lib/learning'

/* Files for learning resources live in a private bucket, so pages use signed
   links that expire. The bucket's own limits are in
   supabase/create-learning-resources.sql; the ones here give a clearer message
   before a long upload starts. */

const BUCKET = 'learning'
const MAX_BYTES = 100 * 1024 * 1024
const LINK_SECONDS = 4 * 60 * 60

/** Extension → the content type the bucket accepts. Browsers often report an
 *  empty or odd type for Office and audio files, so the extension decides. */
const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav',
}

const isImageExt = (ext: string) => TYPES[ext]?.startsWith('image/')

export const FILE_ACCEPT = Object.keys(TYPES).map((e) => `.${e}`).join(',')
export const IMAGE_ACCEPT = Object.keys(TYPES).filter(isImageExt).map((e) => `.${e}`).join(',')

const extensionOf = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

/**
 * Upload one file into the caller's own folder. Uses XMLHttpRequest because
 * supabase-js cannot report progress, and a teaching video on hospital wifi
 * needs it. Rejects with a message that can be shown as it is.
 */
export async function uploadLearningFile(
  file: File,
  { imagesOnly = false, onProgress }: { imagesOnly?: boolean; onProgress?: (percent: number) => void } = {}
): Promise<Required<Pick<LearningAttachment, 'name' | 'path' | 'type' | 'size'>>> {
  const ext = extensionOf(file.name)
  const type = TYPES[ext]
  if (!type || (imagesOnly && !isImageExt(ext))) {
    throw new Error(`${file.name}: use ${imagesOnly ? 'a JPG, PNG, WebP or GIF image' : 'a PDF, Word, PowerPoint, image, video (MP4, MOV, WebM) or audio file'}`)
  }
  if (file.size > MAX_BYTES) {
    throw new Error(`${file.name} is over 100 MB. For long videos, put the video on YouTube or Vimeo and add the link instead.`)
  }

  const { data: { session } } = await createClient().auth.getSession()
  if (!session) throw new Error('You have been signed out. Sign in again to upload files.')

  const path = `${session.user.id}/${crypto.randomUUID()}.${ext}`
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`)
    xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`)
    xhr.setRequestHeader('apikey', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    xhr.setRequestHeader('Content-Type', type)
    xhr.setRequestHeader('Cache-Control', 'max-age=3600')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)) }
    xhr.onerror = () => reject(new Error(`${file.name} did not upload. Check your connection and try again.`))
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      let reason = ''
      try { reason = JSON.parse(xhr.responseText).message } catch { /* not JSON */ }
      console.error('[Learning] upload failed:', xhr.status, xhr.responseText)
      reject(new Error(`${file.name} did not upload${reason ? `: ${reason}` : ''}`))
    }
    xhr.send(file)
  })
  return { name: file.name, path, type, size: file.size }
}

/**
 * Tidy up after files are taken off a resource. The bucket's delete policy
 * keeps anything a resource still refers to, so passing too many is harmless.
 */
export async function removeUnusedFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const { error } = await createClient().storage.from(BUCKET).remove(paths)
  if (error) console.error('[Learning] file clean-up failed:', error.message)
}

const signed = new Map<string, { url: string; expires: number }>()

async function signPaths(paths: string[]): Promise<void> {
  const soon = Date.now() + 10 * 60 * 1000
  const needed = paths.filter((p) => (signed.get(p)?.expires ?? 0) < soon)
  if (needed.length === 0) return
  const { data, error } = await createClient().storage.from(BUCKET).createSignedUrls(needed, LINK_SECONDS)
  if (error) console.error('[Learning] could not open files:', error.message)
  for (const row of data ?? []) {
    if (row.path && row.signedUrl) signed.set(row.path, { url: row.signedUrl, expires: Date.now() + LINK_SECONDS * 1000 })
  }
}

/** Signed links for bucket paths. `urls[path]` is null if a file cannot be opened. */
export function useSignedUrls(paths: string[]): { urls: Record<string, string | null>; ready: boolean } {
  const key = paths.join('|')
  const [state, setState] = useState<{ key: string; urls: Record<string, string | null> }>({ key: '', urls: {} })
  useEffect(() => {
    let active = true
    const list = key ? key.split('|') : []
    signPaths(list).then(() => {
      if (active) setState({ key, urls: Object.fromEntries(list.map((p) => [p, signed.get(p)?.url ?? null])) })
    })
    return () => { active = false }
  }, [key])
  return useMemo(() => ({ urls: state.urls, ready: state.key === key }), [state, key])
}

/** The same signed link, set to save under the name shown on the page. */
export function downloadUrl(url: string, { name, path }: Pick<LearningAttachment, 'name' | 'path'>): string {
  const ext = extensionOf(path ?? '')
  return `${url}&download=${encodeURIComponent(name.toLowerCase().endsWith(`.${ext}`) ? name : `${name}.${ext}`)}`
}
