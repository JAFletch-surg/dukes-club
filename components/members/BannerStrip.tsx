import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { BANNER_CATEGORIES, DEFAULT_LINK_LABEL, isSitePath, type BannerContent } from '@/lib/member-banners'

/** One banner. Shared by the members' area and the preview in Admin → News Banner. */
export default function BannerStrip({ banner, controls }: { banner: BannerContent; controls?: React.ReactNode }) {
  const category = BANNER_CATEGORIES.find((c) => c.value === banner.category)?.label ?? 'News'
  const linkCls = 'inline-flex items-center gap-1 whitespace-nowrap font-semibold text-gold hover:underline'
  const linkContent = <>{banner.link_label || DEFAULT_LINK_LABEL} <ArrowRight size={14} aria-hidden /></>

  return (
    <div className="flex items-start gap-3 bg-navy px-4 py-3 text-sm text-navy-foreground lg:items-center lg:px-6">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-x-3 gap-y-1.5 lg:flex-row lg:items-center">
        <span className="shrink-0 rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-bold text-gold-foreground">
          {category}
        </span>
        <p className="min-w-0 max-w-full break-words">
          <span className="font-semibold">{banner.title}</span>
          {banner.message && <span className="text-navy-foreground/80"> {banner.message}</span>}
          {banner.link_url && (
            <>
              {' '}
              {isSitePath(banner.link_url) ? (
                <Link href={banner.link_url} className={linkCls}>{linkContent}</Link>
              ) : (
                <a href={banner.link_url} target="_blank" rel="noopener noreferrer" className={linkCls}>{linkContent}</a>
              )}
            </>
          )}
        </p>
      </div>
      {controls}
    </div>
  )
}
