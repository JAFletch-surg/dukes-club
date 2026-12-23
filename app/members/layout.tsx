import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { Cormorant_Garamond } from 'next/font/google'
import { AuthProvider } from '@/lib/auth-provider'
import { getAuthUser, getProfile } from '@/lib/supabase/auth'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { londonToday } from '@/lib/bulletin'
import { DISMISSED_COOKIE, type MemberBanner } from '@/lib/member-banners'
import NewsBanner from '@/components/members/NewsBanner'
import MembersLayoutClient from './members-layout-client'

/** Used by the feedback page's headings; see app/admin/layout.tsx. */
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cormorant-garamond',
  display: 'swap',
})

/**
 * Banners to show today, newest first. The date filter repeats the access
 * policy because admins can read every row. A failure only costs the banner.
 */
async function getLiveBanners(): Promise<MemberBanner[]> {
  const today = londonToday()
  const supabase = await createServerSupabaseClient()
  const { data, error } = await supabase
    .from('member_banners')
    .select('id, category, title, message, link_url, link_label, is_active, starts_on, ends_on')
    .eq('is_active', true)
    .lte('starts_on', today)
    .or(`ends_on.is.null,ends_on.gte.${today}`)
    .order('starts_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    console.error('[members] banner lookup failed:', error.message)
    return []
  }
  return data ?? []
}

/**
 * Server shell for the members portal — mirrors app/admin/layout.tsx.
 *
 * Resolves auth once per request (locally-verified claims + one profile
 * query) and seeds the provider, so the sidebar and profile name are there on
 * first paint without the client re-fetching what the server already knows.
 *
 * The redirects below are navigation, NOT the authorization boundary: Next.js
 * does not guarantee a layout re-renders on client-side navigation. Every
 * members page reads Supabase directly under RLS (supabase/rls-policies.sql)
 * and every privileged API route re-authenticates its own caller — that is
 * what actually keeps data in. These checks fail closed anyway.
 */
export default async function MembersLayout({ children }: { children: React.ReactNode }) {
  const user = await getAuthUser()
  if (!user) redirect('/login')

  const [profile, banners, cookieStore] = await Promise.all([getProfile(user.id), getLiveBanners(), cookies()])

  // No row, or the query failed — never render the portal on an unknown state.
  if (!profile) redirect('/login')

  if (profile.approval_status === 'pending') redirect('/pending-approval')
  if (profile.approval_status !== 'approved') redirect('/login')

  const dismissed = cookieStore.get(DISMISSED_COOKIE)?.value.split('.') ?? []

  return (
    <AuthProvider initialUser={user} initialProfile={profile}>
      <div className={cormorant.variable}>
        <MembersLayoutClient banner={<NewsBanner banners={banners} initialDismissed={dismissed} />}>
          {children}
        </MembersLayoutClient>
      </div>
    </AuthProvider>
  )
}
