'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import BannerStrip from '@/components/members/BannerStrip'
import { DISMISSED_COOKIE, type MemberBanner } from '@/lib/member-banners'

const ONE_YEAR = 60 * 60 * 24 * 365
const buttonCls = 'flex h-7 w-7 items-center justify-center rounded-md text-navy-foreground/70 hover:bg-navy-foreground/10 hover:text-navy-foreground'

/**
 * The strip at the top of every members' page. app/members/layout.tsx loads the
 * live banners and reads the cookie, so a closed one never flashes up.
 */
export default function NewsBanner({ banners, initialDismissed }: {
  banners: MemberBanner[]
  initialDismissed: string[]
}) {
  const pathname = usePathname()
  const [dismissed, setDismissed] = useState(initialDismissed)
  const [index, setIndex] = useState(0)

  const visible = banners.filter((b) => !dismissed.includes(b.id))
  // Messages is sized to fill the window exactly, so a strip above it would
  // push the reply box off the bottom.
  if (visible.length === 0 || pathname.startsWith('/members/messages')) return null

  const current = Math.min(index, visible.length - 1)
  const banner = visible[current]
  const step = (by: number) => setIndex((current + by + visible.length) % visible.length)

  const dismiss = () => {
    // Only ids that are still live are kept, so the cookie cannot grow forever.
    const next = banners.map((b) => b.id).filter((id) => id === banner.id || dismissed.includes(id))
    document.cookie = `${DISMISSED_COOKIE}=${next.join('.')}; path=/members; max-age=${ONE_YEAR}; samesite=lax`
    setDismissed(next)
    setIndex(current)
  }

  return (
    <section aria-label="Club news" className="-mx-4 -mt-4 mb-4 lg:-mx-6 lg:-mt-6 lg:mb-6">
      <BannerStrip
        banner={banner}
        controls={
          <div className="flex shrink-0 items-center gap-0.5">
            {visible.length > 1 && (
              <>
                <button type="button" onClick={() => step(-1)} aria-label="Previous news item" className={buttonCls}>
                  <ChevronLeft size={16} />
                </button>
                <span aria-live="polite" className="text-xs tabular-nums text-navy-foreground/70">
                  {current + 1}/{visible.length}
                </span>
                <button type="button" onClick={() => step(1)} aria-label="Next news item" className={buttonCls}>
                  <ChevronRight size={16} />
                </button>
              </>
            )}
            <button type="button" onClick={dismiss} aria-label={`Dismiss: ${banner.title}`} className={buttonCls}>
              <X size={16} />
            </button>
          </div>
        }
      />
    </section>
  )
}
