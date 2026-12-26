import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { learningDecisionEmail, learningSubmittedEmail } from '@/lib/emails/templates'
import { LEARNING_TOPICS, resourceHref, type LearningResource } from '@/lib/learning'
import { FROM_EMAIL, resend } from '@/lib/resend'
import { isAdminRole } from '@/lib/supabase/auth'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.thedukesclub.org.uk'
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'info@thedukesclub.org.uk'

/**
 * Tells the admins about a new submission, or the author about a decision.
 *
 * The caller only names a resource. Who is emailed, and what it says, comes
 * from the row itself, and notified_at means each change of status is emailed
 * at most once however often this is called.
 */
export async function POST(request: NextRequest) {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

  const token = request.headers.get('authorization')?.replace(/^Bearer /, '')
  const { data: { user } } = token ? await supabase.auth.getUser(token) : { data: { user: null } }
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await request.json().catch(() => ({ id: null })) as { id: string | null }
  if (typeof id !== 'string') return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const [{ data: caller }, { data: resource }] = await Promise.all([
    supabase.from('profiles').select('role, approval_status').eq('id', user.id).maybeSingle(),
    supabase.from('learning_resources').select('id, slug, title, topic, status, author_id, revises_id, review_note, status_changed_at, notified_at').eq('id', id).maybeSingle(),
  ])
  const row = resource as (LearningResource & { notified_at: string | null }) | null
  const isAdmin = isAdminRole(caller?.role) && caller?.approval_status === 'approved'
  const isAuthor = !!row && row.author_id === user.id
  if (!row || (!isAuthor && !isAdmin)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const nothing = NextResponse.json({ sent: false })
  if (row.notified_at && row.notified_at >= row.status_changed_at) return nothing

  const { data: author } = row.author_id
    ? await supabase.from('profiles').select('full_name, email').eq('id', row.author_id).maybeSingle()
    : { data: null }

  let to: string[] = []
  let email: { subject: string; html: string }
  if (row.status === 'pending' && isAuthor) {
    const { data: admins } = await supabase.from('profiles').select('email').in('role', ['admin', 'super_admin']).eq('approval_status', 'approved')
    to = (admins ?? []).map((a) => a.email).filter(Boolean)
    if (to.length === 0) to = [ADMIN_EMAIL]
    email = learningSubmittedEmail({
      authorName: author?.full_name || 'A member', title: row.title, topic: LEARNING_TOPICS[row.topic].label,
      isEdit: !!row.revises_id, reviewUrl: `${SITE_URL}${resourceHref(row)}`,
    })
  } else if (['published', 'superseded', 'changes'].includes(row.status) && isAdmin && !isAuthor && author?.email) {
    // An approved edit's own row now holds the old version, so link to the live page.
    const { data: live } = row.revises_id
      ? await supabase.from('learning_resources').select('id, slug, title').eq('id', row.revises_id).maybeSingle()
      : { data: null }
    const sentBack = row.status === 'changes'
    to = [author.email]
    email = learningDecisionEmail({
      name: author.full_name || 'Member', title: sentBack ? row.title : live?.title ?? row.title, isEdit: !!row.revises_id,
      sentBackNote: sentBack ? row.review_note || '' : null,
      url: `${SITE_URL}${sentBack ? '/members/learning/mine' : resourceHref(live ?? row)}`,
    })
  } else return nothing

  // Claim it first, so two calls at once cannot both send.
  const claim = supabase.from('learning_resources').update({ notified_at: new Date().toISOString() }).eq('id', row.id).eq('status_changed_at', row.status_changed_at)
  const { data: claimed } = await (row.notified_at ? claim.eq('notified_at', row.notified_at) : claim.is('notified_at', null)).select('id')
  if (!claimed?.length) return nothing

  const { error } = await resend.emails.send({ from: FROM_EMAIL, to, subject: email.subject, html: email.html })
  if (error) {
    console.error('[learning] notification email failed:', error)
    return NextResponse.json({ error: 'Email failed' }, { status: 502 })
  }
  return NextResponse.json({ sent: true })
}
