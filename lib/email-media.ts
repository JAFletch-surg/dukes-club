'use client'

// Gets pictures and videos ready to go in an email.

import { videoEmbedUrl } from '@/lib/learning'
import { createClient } from '@/lib/supabase/client'

/** Twice the width of the email's text column, so pictures stay sharp. */
const MAX_WIDTH = 1200
/** Below this a picture is left as it is. */
const SMALL_BYTES = 500 * 1024
/** PNG suits logos and diagrams. A PNG over this is a photo, and far smaller as a JPG. */
const MAX_PNG_BYTES = 800 * 1024
/** An animated GIF can't be made smaller here without losing the animation. */
const MAX_GIF_BYTES = 5 * 1024 * 1024

/**
 * Shrink a picture to email size. A photo straight off a phone is several
 * megabytes, which every member would download each time they open the email.
 * WebP and the like become JPG, as Outlook can't show them.
 */
export async function prepareEmailImage(file: File): Promise<{ file: File; width: number }> {
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(file) } catch {
    throw new Error(`${file.name} could not be read as a picture. Save it as a JPG or PNG and try again.`)
  }
  const { width, height } = bitmap

  if (file.type === 'image/gif') {
    if (file.size > MAX_GIF_BYTES) throw new Error(`${file.name} is over 5 MB, which is too large for an email.`)
    return { file, width }
  }
  if (width <= MAX_WIDTH && file.size <= SMALL_BYTES && /^image\/(jpeg|png)$/.test(file.type)) return { file, width }

  const canvas = document.createElement('canvas')
  const scale = Math.min(1, MAX_WIDTH / width)
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const context = canvas.getContext('2d')!

  const encode = async (type: 'image/png' | 'image/jpeg'): Promise<File> => {
    // JPG has no transparency; without this, clear areas come out black.
    if (type === 'image/jpeg') { context.fillStyle = '#FFFFFF'; context.fillRect(0, 0, canvas.width, canvas.height) }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
    if (!blob) throw new Error(`${file.name} could not be resized.`)
    return new File([blob], `picture.${type === 'image/png' ? 'png' : 'jpg'}`, { type })
  }

  const png = file.type === 'image/png' ? await encode('image/png') : null
  const ready = png && png.size <= MAX_PNG_BYTES ? png : await encode('image/jpeg')
  return { file: ready, width: canvas.width }
}

/** YouTube only has the large still for some videos, and sends a tiny grey one otherwise. */
function youTubeStill(id: string): Promise<string> {
  const still = (name: string) => `https://i.ytimg.com/vi/${id}/${name}.jpg`
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(still(image.naturalWidth > 120 ? 'maxresdefault' : 'mqdefault'))
    image.onerror = () => resolve(still('mqdefault'))
    image.src = still('maxresdefault')
  })
}

/**
 * The still picture and title for a video link, as far as they can be found:
 * YouTube, Vimeo, or a video in the members' library. Either may come back
 * empty, and the editor lets both be filled in by hand.
 */
export async function lookUpVideo(url: string): Promise<{ title: string; poster: string }> {
  const embed = videoEmbedUrl(url) ?? ''
  try {
    const youTube = /youtube-nocookie\.com\/embed\/([\w-]+)/.exec(embed)?.[1]
    if (youTube) return { title: '', poster: await youTubeStill(youTube) }

    const vimeo = /player\.vimeo\.com\/video\/(\d+)/.exec(embed)?.[1]
    if (vimeo) {
      const response = await fetch(`/api/vimeo/video?id=${vimeo}`)
      const data = response.ok ? await response.json() : {}
      return { title: data.name || '', poster: data.thumbnail_url || '' }
    }

    const { pathname, searchParams } = new URL(url, window.location.origin)
    const slug = pathname === '/members/videos' ? searchParams.get('v') : null
    if (slug) {
      const { data } = await createClient().from('videos').select('title, thumbnail_url').eq('slug', slug).maybeSingle()
      return { title: data?.title || '', poster: data?.thumbnail_url || '' }
    }
  } catch { /* leave both for the admin to fill in */ }
  return { title: '', poster: '' }
}
