-- =============================================================================
-- THE DUKES' CLUB — Round-up digest: custom items + section order
-- =============================================================================
-- Lets the admin team write their own items for the round-up email, and put
-- them and the built-in sections in any order. Managed from Admin → Round-Up
-- Email.
--
-- Run this whole script in the Supabase SQL Editor BEFORE deploying the code
-- that uses it: the round-up sender and the email preference pages read the
-- columns added in sections 2 to 4. It is safe to run more than once.
--
-- Needs create-digest-preferences.sql, add-digest-videos-and-ranking.sql,
-- add-digest-curation.sql and create-bulletin-board.sql to have been run
-- already.
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. TABLE: digest_custom_items
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS digest_custom_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 150),

  -- The editor's document, not HTML. lib/emails/digest-body.ts turns it into
  -- markup that email apps can display.
  body JSONB,

  -- FALSE: each member gets it once, in their next round-up.
  -- TRUE: it is in every round-up until its last day.
  repeats BOOLEAN NOT NULL DEFAULT FALSE,

  -- Both days inclusive, UK time. What a missing last day means is decided by
  -- customItemLastDay() in lib/emails/digest-custom.ts.
  starts_on DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/London')::date,
  ends_on DATE,

  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  -- Maintained by the trigger below.
  published_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT digest_custom_items_date_order CHECK (ends_on IS NULL OR ends_on >= starts_on)
);

-- published_at moves only when an item is published, never on an edit, so
-- fixing a typo does not send it to everybody again.
CREATE OR REPLACE FUNCTION digest_custom_items_before_write()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  IF NEW.status = 'draft' THEN
    NEW.published_at = NULL;
  ELSIF TG_OP = 'INSERT' OR OLD.status <> 'published' THEN
    NEW.published_at = now();
  ELSE
    NEW.published_at = OLD.published_at;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS digest_custom_items_before_write ON digest_custom_items;
CREATE TRIGGER digest_custom_items_before_write
  BEFORE INSERT OR UPDATE ON digest_custom_items
  FOR EACH ROW EXECUTE FUNCTION digest_custom_items_before_write();

-- Admins only. The sender reads it with the service role, which bypasses RLS.
ALTER TABLE digest_custom_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "digest_custom_items_select_admin" ON digest_custom_items;
DROP POLICY IF EXISTS "digest_custom_items_insert_admin" ON digest_custom_items;
DROP POLICY IF EXISTS "digest_custom_items_update_admin" ON digest_custom_items;
DROP POLICY IF EXISTS "digest_custom_items_delete_admin" ON digest_custom_items;

CREATE POLICY "digest_custom_items_select_admin" ON digest_custom_items
  FOR SELECT TO authenticated USING (is_admin());

CREATE POLICY "digest_custom_items_insert_admin" ON digest_custom_items
  FOR INSERT TO authenticated WITH CHECK (is_admin());

CREATE POLICY "digest_custom_items_update_admin" ON digest_custom_items
  FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());

CREATE POLICY "digest_custom_items_delete_admin" ON digest_custom_items
  FOR DELETE TO authenticated USING (is_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Running order
-- ─────────────────────────────────────────────────────────────────────────────
-- One list for the whole email: 'events', 'posts', 'bulletin', 'videos' and
-- the ids of custom items, in the order they appear. An empty list is the
-- original order. Anything missing or left over is dealt with by
-- resolveLayout() in lib/emails/digest-custom.ts.

ALTER TABLE digest_settings
  ADD COLUMN IF NOT EXISTS layout TEXT[] NOT NULL DEFAULT '{}';

INSERT INTO digest_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Member preference
-- ─────────────────────────────────────────────────────────────────────────────
-- On for existing subscribers, as the other sections were. The exception is
-- anyone who has switched every section off: they were told that stops the
-- round-up, so a new section must not start it again.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'digest_preferences' AND column_name = 'include_custom'
  ) THEN
    ALTER TABLE digest_preferences ADD COLUMN include_custom BOOLEAN NOT NULL DEFAULT TRUE;

    UPDATE digest_preferences SET include_custom = FALSE
    WHERE NOT (include_events OR include_news OR include_videos OR include_bulletin);
  END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Send log
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE digest_sends
  ADD COLUMN IF NOT EXISTS custom_count INTEGER NOT NULL DEFAULT 0;
