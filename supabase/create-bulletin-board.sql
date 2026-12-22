-- =============================================================================
-- THE DUKES' CLUB — Community bulletin board
-- =============================================================================
-- Members-only notices (external events and courses, surveys, research, jobs),
-- posted by admins from Admin → Bulletin Board, shown at /members/bulletin and
-- included in the round-up email.
--
-- Run this whole script in the Supabase SQL Editor BEFORE deploying the code
-- that uses it: the round-up sender and the email preference pages read the
-- columns added in sections 4 and 5. It is safe to run more than once.
--
-- Needs create-digest-preferences.sql, add-digest-videos-and-ranking.sql and
-- add-digest-curation.sql to have been run already.
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. TABLE: bulletin_posts
-- ─────────────────────────────────────────────────────────────────────────────
-- Separate from `posts` because published posts are public, including to
-- logged-out visitors, and these are for approved members only.

CREATE TABLE IF NOT EXISTS bulletin_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('event', 'survey', 'research', 'job')),

  summary TEXT,
  body_html TEXT,
  body_plain TEXT,
  image_url TEXT,

  organisation TEXT,
  location TEXT,
  link_url TEXT,
  contact_name TEXT,
  contact_email TEXT,

  starts_on DATE,
  ends_on DATE,
  closes_on DATE,

  -- Text that only one category uses: cost, audience, ethics approval and so
  -- on. The keys are defined in lib/bulletin.ts.
  details JSONB NOT NULL DEFAULT '{}'::jsonb,

  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  show_on_calendar BOOLEAN NOT NULL DEFAULT FALSE,

  -- Round-up email: chosen for the next issue, and its position. See
  -- add-digest-curation.sql.
  digest_rank INTEGER,

  -- Both maintained by the trigger below.
  published_at TIMESTAMPTZ,
  expires_on DATE NOT NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT bulletin_posts_event_has_date CHECK (category <> 'event' OR starts_on IS NOT NULL),
  CONSTRAINT bulletin_posts_date_order CHECK (ends_on IS NULL OR ends_on >= starts_on)
);

CREATE INDEX IF NOT EXISTS bulletin_posts_live_idx
  ON bulletin_posts (expires_on, published_at DESC) WHERE status = 'published';

-- Works out when a notice went up and when it comes down, so the board, the
-- email and the access policy all agree.
--   * published_at moves only when a notice goes up, never on an edit, so
--     fixing a typo does not put it in everybody's next email again.
--   * An event expires after its last day. Anything else expires after its
--     closing date, or 60 days after going up if it has none.
CREATE OR REPLACE FUNCTION bulletin_posts_before_write()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();

  IF NEW.status = 'published' THEN
    IF TG_OP = 'INSERT' OR OLD.status <> 'published' THEN
      NEW.published_at = now();
    ELSE
      NEW.published_at = OLD.published_at;
    END IF;
  ELSE
    NEW.digest_rank = NULL;
  END IF;

  IF NEW.category = 'event' THEN
    NEW.expires_on = COALESCE(NEW.ends_on, NEW.starts_on, CURRENT_DATE);
  ELSE
    NEW.starts_on = NULL;
    NEW.ends_on = NULL;
    NEW.show_on_calendar = FALSE;
    NEW.expires_on = COALESCE(
      NEW.closes_on,
      (COALESCE(NEW.published_at, now()) AT TIME ZONE 'Europe/London')::date + 60
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS bulletin_posts_before_write ON bulletin_posts;
CREATE TRIGGER bulletin_posts_before_write
  BEFORE INSERT OR UPDATE ON bulletin_posts
  FOR EACH ROW EXECUTE FUNCTION bulletin_posts_before_write();

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. RLS
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE bulletin_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "bulletin_posts_select_member" ON bulletin_posts;
DROP POLICY IF EXISTS "bulletin_posts_select_admin" ON bulletin_posts;
DROP POLICY IF EXISTS "bulletin_posts_insert_admin" ON bulletin_posts;
DROP POLICY IF EXISTS "bulletin_posts_update_admin" ON bulletin_posts;
DROP POLICY IF EXISTS "bulletin_posts_delete_admin" ON bulletin_posts;

CREATE POLICY "bulletin_posts_select_member" ON bulletin_posts
  FOR SELECT TO authenticated
  USING (
    status = 'published'
    AND expires_on >= (now() AT TIME ZONE 'Europe/London')::date
    AND is_approved_member()
  );

CREATE POLICY "bulletin_posts_select_admin" ON bulletin_posts
  FOR SELECT TO authenticated USING (is_admin());

CREATE POLICY "bulletin_posts_insert_admin" ON bulletin_posts
  FOR INSERT TO authenticated WITH CHECK (is_admin());

CREATE POLICY "bulletin_posts_update_admin" ON bulletin_posts
  FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());

CREATE POLICY "bulletin_posts_delete_admin" ON bulletin_posts
  FOR DELETE TO authenticated USING (is_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Events calendar
-- ─────────────────────────────────────────────────────────────────────────────
-- An event notice with show_on_calendar gets one linked calendar_dates row.
-- The calendar is public, so only the title, dates and external link are
-- copied. Taking the notice down or deleting it removes the row; simply
-- expiring does not, so past dates stay on the calendar.

ALTER TABLE calendar_dates
  ADD COLUMN IF NOT EXISTS bulletin_post_id UUID UNIQUE
  REFERENCES bulletin_posts(id) ON DELETE CASCADE;

CREATE OR REPLACE FUNCTION bulletin_posts_sync_calendar()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'published' AND NEW.show_on_calendar THEN
    INSERT INTO calendar_dates (title, start_date, end_date, category, url, is_members_only, bulletin_post_id)
    VALUES (NEW.title, NEW.starts_on, NEW.ends_on, 'external', NEW.link_url, FALSE, NEW.id)
    ON CONFLICT (bulletin_post_id) DO UPDATE SET
      title = EXCLUDED.title,
      start_date = EXCLUDED.start_date,
      end_date = EXCLUDED.end_date,
      url = EXCLUDED.url;
  ELSE
    DELETE FROM calendar_dates WHERE bulletin_post_id = NEW.id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS bulletin_posts_sync_calendar ON bulletin_posts;
CREATE TRIGGER bulletin_posts_sync_calendar
  AFTER INSERT OR UPDATE ON bulletin_posts
  FOR EACH ROW EXECUTE FUNCTION bulletin_posts_sync_calendar();

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Round-up email: preferences and send log
-- ─────────────────────────────────────────────────────────────────────────────
-- Defaults to TRUE so existing subscribers receive the section, as videos did.

ALTER TABLE digest_preferences
  ADD COLUMN IF NOT EXISTS include_bulletin BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE digest_sends
  ADD COLUMN IF NOT EXISTS bulletin_count INTEGER NOT NULL DEFAULT 0;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Round-up email: curation
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE digest_settings
  ADD COLUMN IF NOT EXISTS bulletin_autofill BOOLEAN NOT NULL DEFAULT TRUE;
