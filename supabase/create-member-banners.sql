-- =============================================================================
-- THE DUKES' CLUB — Members' area news banner
-- =============================================================================
-- Short promotions (new features, news, courses, events) shown in a strip at
-- the top of the members' area. Managed from Admin → News Banner.
--
-- Run this whole script in the Supabase SQL Editor. It is safe to run more than
-- once. Until it has been run, no banner shows and the admin page reports an
-- error; nothing else is affected.
--
-- Needs is_admin() and is_approved_member() from rls-policies.sql.
-- =============================================================================

CREATE TABLE IF NOT EXISTS member_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN ('feature', 'news', 'course', 'event', 'notice')),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  message TEXT CHECK (char_length(message) <= 160),

  -- A web address, or a path on this site such as /members/videos.
  link_url TEXT CHECK (link_url ~* '^(https?://|/($|[^/\\]))'),
  link_label TEXT CHECK (char_length(link_label) <= 30),

  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  -- Both days inclusive, UK time. No end date means until switched off.
  starts_on DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/London')::date,
  ends_on DATE,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT member_banners_date_order CHECK (ends_on IS NULL OR ends_on >= starts_on)
);

ALTER TABLE member_banners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "member_banners_select_member" ON member_banners;
DROP POLICY IF EXISTS "member_banners_select_admin" ON member_banners;
DROP POLICY IF EXISTS "member_banners_insert_admin" ON member_banners;
DROP POLICY IF EXISTS "member_banners_update_admin" ON member_banners;
DROP POLICY IF EXISTS "member_banners_delete_admin" ON member_banners;

CREATE POLICY "member_banners_select_member" ON member_banners
  FOR SELECT TO authenticated
  USING (
    is_active
    AND starts_on <= (now() AT TIME ZONE 'Europe/London')::date
    AND (ends_on IS NULL OR ends_on >= (now() AT TIME ZONE 'Europe/London')::date)
    AND is_approved_member()
  );

CREATE POLICY "member_banners_select_admin" ON member_banners
  FOR SELECT TO authenticated USING (is_admin());

CREATE POLICY "member_banners_insert_admin" ON member_banners
  FOR INSERT TO authenticated WITH CHECK (is_admin());

CREATE POLICY "member_banners_update_admin" ON member_banners
  FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());

CREATE POLICY "member_banners_delete_admin" ON member_banners
  FOR DELETE TO authenticated USING (is_admin());
