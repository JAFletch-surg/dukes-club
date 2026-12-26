-- =============================================================================
-- THE DUKES' CLUB — Learning resources
-- =============================================================================
-- Revision notes and teaching materials at /members/learning. Members write
-- articles or upload files; nothing is visible to other members until an admin
-- approves it in Admin → Learning Resources.
--
-- Run this whole script in the Supabase SQL Editor BEFORE deploying the code
-- that uses it. It is safe to run more than once. It also creates the private
-- storage bucket, so there is no dashboard step.
--
-- Needs is_admin() and is_approved_member() from rls-policies.sql.
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. TABLE: learning_resources
-- ─────────────────────────────────────────────────────────────────────────────
-- status:
--   draft       only the author can see it
--   pending     submitted, waiting for an admin
--   changes     sent back to the author with a review_note
--   published   visible to approved members
--   archived    taken down by an admin
--   superseded  an earlier version of a published resource
--
-- A suggested edit is a row whose revises_id points at the published resource.
-- Approving it swaps the two rows' content, so the edit goes live and the old
-- text is kept as the superseded version. The live row, its slug and its links
-- never change.

CREATE TABLE IF NOT EXISTS learning_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE,

  kind TEXT NOT NULL DEFAULT 'article' CHECK (kind IN ('article', 'upload')),
  topic TEXT NOT NULL CHECK (topic IN (
    'cancer', 'ibd', 'proctology', 'pelvic-floor', 'emergency',
    'endoscopy', 'robotics', 'abdominal-wall', 'misc'
  )),
  title TEXT NOT NULL CHECK (btrim(title) <> ''),
  summary TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',

  -- The article as an editor document, not HTML: the site renders only the
  -- node types it knows, so submitted text can never carry a script.
  body JSONB,
  -- [{ path, name, type, size }] for uploads, [{ url, name }] for web links.
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(attachments) = 'array'),

  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'pending', 'changes', 'published', 'archived', 'superseded'
  )),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,

  author_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  last_editor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,

  revises_id UUID REFERENCES learning_resources(id) ON DELETE CASCADE,
  -- Version of the live resource that the edit was written against.
  base_version INTEGER,
  -- What the contributor says they changed, and what the admin asked for.
  edit_note TEXT,
  review_note TEXT,

  submitted_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  edited_at TIMESTAMPTZ,
  -- Set by /api/learning/notify so a decision is only emailed once.
  notified_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Everything below is maintained by the trigger.
  version INTEGER NOT NULL DEFAULT 1,
  status_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  file_paths TEXT[] NOT NULL DEFAULT '{}',
  body_text TEXT,
  search TSVECTOR,

  CONSTRAINT learning_resources_edits_not_live
    CHECK (revises_id IS NULL OR status NOT IN ('published', 'archived'))
);

CREATE INDEX IF NOT EXISTS learning_resources_status_idx ON learning_resources (status, published_at DESC);
CREATE INDEX IF NOT EXISTS learning_resources_author_idx ON learning_resources (author_id);
CREATE INDEX IF NOT EXISTS learning_resources_revises_idx ON learning_resources (revises_id);
CREATE INDEX IF NOT EXISTS learning_resources_files_idx ON learning_resources USING GIN (file_paths);
CREATE INDEX IF NOT EXISTS learning_resources_search_idx ON learning_resources USING GIN (search);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Triggers
-- ─────────────────────────────────────────────────────────────────────────────

-- Plain text of an editor document, one block per line.
CREATE OR REPLACE FUNCTION learning_body_text(node JSONB)
RETURNS TEXT AS $$
DECLARE
  child JSONB;
  result TEXT := '';
BEGIN
  IF node ? 'text' THEN RETURN node ->> 'text'; END IF;

  IF jsonb_typeof(node -> 'content') = 'array' THEN
    FOR child IN SELECT * FROM jsonb_array_elements(node -> 'content') LOOP
      result := result || COALESCE(learning_body_text(child), '');
    END LOOP;
  END IF;

  CASE node ->> 'type'
    WHEN 'paragraph', 'heading' THEN result := result || E'\n';
    WHEN 'figure' THEN result := result || COALESCE(node #>> '{attrs,caption}', '') || E'\n';
    WHEN 'hardBreak' THEN result := ' ';
    ELSE NULL;
  END CASE;
  RETURN result;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION learning_resources_before_write()
RETURNS TRIGGER AS $$
DECLARE
  -- auth.uid() is null for the SQL editor and the service role.
  trusted BOOLEAN := auth.uid() IS NULL OR is_admin();
  base TEXT;
  n INTEGER := 1;
BEGIN
  -- Members own their text and nothing else. The access policies limit which
  -- rows and statuses they can write; this limits which columns.
  IF NOT trusted THEN
    IF TG_OP = 'INSERT' THEN
      NEW.slug := NULL;
      NEW.is_featured := FALSE;
      NEW.last_editor_id := NULL;
      NEW.review_note := NULL;
      NEW.published_at := NULL;
      NEW.edited_at := NULL;
      NEW.notified_at := NULL;
    ELSE
      NEW.slug := OLD.slug;
      NEW.is_featured := OLD.is_featured;
      NEW.revises_id := OLD.revises_id;
      NEW.review_note := OLD.review_note;
      NEW.published_at := OLD.published_at;
      NEW.edited_at := OLD.edited_at;
      NEW.notified_at := OLD.notified_at;
      -- NULL is let through: that is ON DELETE SET NULL when an account goes.
      IF NEW.last_editor_id IS NOT NULL THEN NEW.last_editor_id := OLD.last_editor_id; END IF;
    END IF;
  END IF;

  NEW.updated_at := now();
  IF TG_OP = 'INSERT' THEN
    NEW.version := 1;
    NEW.status_changed_at := now();
  ELSE
    -- The version moves whenever the content does, so an approval can prove
    -- that what goes live is what the admin read.
    NEW.version := OLD.version + (
      (NEW.kind, NEW.topic, NEW.title, NEW.summary, NEW.tags, NEW.body, NEW.attachments)
      IS DISTINCT FROM
      (OLD.kind, OLD.topic, OLD.title, OLD.summary, OLD.tags, OLD.body, OLD.attachments)
    )::int;
    NEW.status_changed_at := CASE WHEN NEW.status <> OLD.status THEN now() ELSE OLD.status_changed_at END;
  END IF;

  IF NEW.status = 'pending' AND (TG_OP = 'INSERT' OR OLD.status <> 'pending') THEN
    NEW.submitted_at := now();
  END IF;

  IF NEW.status = 'published' THEN
    NEW.published_at := COALESCE(NEW.published_at, now());
    IF NEW.slug IS NULL THEN
      base := btrim(left(btrim(regexp_replace(
        lower(translate(NEW.title, '''’‘', '')), '[^a-z0-9]+', '-', 'g'), '-'), 80), '-');
      IF base = '' THEN base := 'resource'; END IF;
      NEW.slug := base;
      -- 'contribute' and 'mine' are pages in their own right.
      WHILE NEW.slug IN ('contribute', 'mine')
        OR EXISTS (SELECT 1 FROM learning_resources r WHERE r.slug = NEW.slug AND r.id <> NEW.id)
      LOOP
        n := n + 1;
        NEW.slug := base || '-' || n;
      END LOOP;
    END IF;
  END IF;

  NEW.body_text := NULLIF(btrim(learning_body_text(NEW.body), E' \n'), '');

  NEW.file_paths := ARRAY(
    SELECT a ->> 'path' FROM jsonb_array_elements(NEW.attachments) a WHERE a ->> 'path' IS NOT NULL
    UNION
    SELECT p #>> '{}' FROM jsonb_path_query(NEW.body, 'strict $.**.attrs.path') p WHERE jsonb_typeof(p) = 'string'
  );

  -- 'english' matches word forms (fistula / fistulae, stage / staging);
  -- 'simple' keeps whole words so a half-typed one still finds them.
  SELECT
    setweight(to_tsvector('english', t.title), 'A') || setweight(to_tsvector('simple', t.title), 'A') ||
    setweight(to_tsvector('english', t.tags), 'A') || setweight(to_tsvector('simple', t.tags), 'A') ||
    setweight(to_tsvector('english', t.summary), 'B') || setweight(to_tsvector('simple', t.summary), 'B') ||
    setweight(to_tsvector('english', t.body), 'C') || setweight(to_tsvector('simple', t.body), 'C')
  INTO NEW.search
  FROM (SELECT
    NEW.title AS title,
    array_to_string(NEW.tags, ' ') AS tags,
    COALESCE(NEW.summary, '') || ' ' || COALESCE(
      (SELECT string_agg(regexp_replace(a ->> 'name', '[._-]+', ' ', 'g'), ' ') FROM jsonb_array_elements(NEW.attachments) a), '') AS summary,
    COALESCE(NEW.body_text, '') AS body
  ) t;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS learning_resources_before_write ON learning_resources;
CREATE TRIGGER learning_resources_before_write
  BEFORE INSERT OR UPDATE ON learning_resources
  FOR EACH ROW EXECUTE FUNCTION learning_resources_before_write();

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. RLS
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE learning_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "learning_resources_select_member" ON learning_resources;
DROP POLICY IF EXISTS "learning_resources_select_own" ON learning_resources;
DROP POLICY IF EXISTS "learning_resources_select_admin" ON learning_resources;
DROP POLICY IF EXISTS "learning_resources_insert_own" ON learning_resources;
DROP POLICY IF EXISTS "learning_resources_update_own" ON learning_resources;
DROP POLICY IF EXISTS "learning_resources_update_admin" ON learning_resources;
DROP POLICY IF EXISTS "learning_resources_delete_own" ON learning_resources;
DROP POLICY IF EXISTS "learning_resources_delete_admin" ON learning_resources;

CREATE POLICY "learning_resources_select_member" ON learning_resources
  FOR SELECT TO authenticated USING (status = 'published' AND is_approved_member());

CREATE POLICY "learning_resources_select_own" ON learning_resources
  FOR SELECT TO authenticated USING (author_id = auth.uid());

-- Drafts stay private to their author, even from admins.
CREATE POLICY "learning_resources_select_admin" ON learning_resources
  FOR SELECT TO authenticated USING (status <> 'draft' AND is_admin());

CREATE POLICY "learning_resources_insert_own" ON learning_resources
  FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND status IN ('draft', 'pending') AND is_approved_member());

CREATE POLICY "learning_resources_update_own" ON learning_resources
  FOR UPDATE TO authenticated
  USING (author_id = auth.uid() AND status IN ('draft', 'pending', 'changes') AND is_approved_member())
  WITH CHECK (author_id = auth.uid() AND status IN ('draft', 'pending', 'changes') AND is_approved_member());

CREATE POLICY "learning_resources_update_admin" ON learning_resources
  FOR UPDATE TO authenticated USING (status <> 'draft' AND is_admin()) WITH CHECK (is_admin());

CREATE POLICY "learning_resources_delete_own" ON learning_resources
  FOR DELETE TO authenticated USING (author_id = auth.uid() AND status IN ('draft', 'pending', 'changes'));

CREATE POLICY "learning_resources_delete_admin" ON learning_resources
  FOR DELETE TO authenticated USING (status <> 'draft' AND is_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Approving
-- ─────────────────────────────────────────────────────────────────────────────
-- Publishes a submission, merges a suggested edit, puts back an archived
-- resource or restores an earlier version. p_version is the version the admin
-- was looking at; if the author has changed it since, nothing is published.
-- Returns the slug of the live resource.

CREATE OR REPLACE FUNCTION publish_learning_resource(p_id UUID, p_version INTEGER)
RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  r learning_resources;
  live learning_resources;
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Only admins can publish learning resources'; END IF;

  SELECT * INTO r FROM learning_resources WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR r.status = 'draft' THEN RAISE EXCEPTION 'This submission no longer exists'; END IF;
  IF r.version <> p_version THEN
    RAISE EXCEPTION 'This was changed after you opened it. Reload the page and read it again before publishing.';
  END IF;

  IF r.revises_id IS NULL THEN
    UPDATE learning_resources SET status = 'published', review_note = NULL WHERE id = r.id RETURNING * INTO r;
    RETURN r.slug;
  END IF;

  SELECT * INTO live FROM learning_resources WHERE id = r.revises_id FOR UPDATE;

  UPDATE learning_resources SET
    kind = r.kind, topic = r.topic, title = r.title, summary = r.summary,
    tags = r.tags, body = r.body, attachments = r.attachments,
    edited_at = now(),
    last_editor_id = CASE WHEN r.status = 'superseded' THEN auth.uid() ELSE r.author_id END
  WHERE id = live.id;

  UPDATE learning_resources SET
    kind = live.kind, topic = live.topic, title = live.title, summary = live.summary,
    tags = live.tags, body = live.body, attachments = live.attachments,
    status = 'superseded', review_note = NULL
  WHERE id = r.id;

  RETURN live.slug;
END;
$$;

REVOKE ALL ON FUNCTION publish_learning_resource(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION publish_learning_resource(UUID, INTEGER) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Search
-- ─────────────────────────────────────────────────────────────────────────────
-- Every word must match, the last few letters of any word may be missing, and
-- title and tag matches come first. Runs as the caller, so the policies above
-- still apply. In the snippet, matches are wrapped in [[ ]].

CREATE OR REPLACE FUNCTION search_learning_resources(q TEXT)
RETURNS TABLE (id UUID, snippet TEXT)
LANGUAGE sql STABLE SET search_path = public
AS $$
  WITH words AS (
    SELECT m[1] AS w FROM regexp_matches(lower(translate(left(q, 200), '''’‘', '')), '[[:alnum:]]+', 'g') m
  ), query AS (
    -- Stop words such as "of" become empty queries, which && leaves out.
    SELECT string_agg(
      '(' || quote_literal(w) || ':*' ||
      COALESCE(' | ' || NULLIF(to_tsquery('english', quote_literal(w) || ':*')::text, ''), '') || ')', ' & '
    )::tsquery AS ts
    FROM words
    WHERE to_tsquery('english', quote_literal(w))::text <> ''
  )
  SELECT r.id,
    CASE WHEN to_tsvector('simple', COALESCE(r.body_text, '')) @@ query.ts
      THEN ts_headline('simple', r.body_text, query.ts, 'StartSel=[[, StopSel=]], MaxWords=30, MinWords=15')
    END
  FROM learning_resources r, query
  WHERE r.status = 'published' AND r.search @@ query.ts
  ORDER BY ts_rank(r.search, query.ts) DESC, r.published_at DESC
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Files
-- ─────────────────────────────────────────────────────────────────────────────
-- A private bucket, unlike `media`: files open through short-lived signed
-- links, and only for people the policies below let in. Files are stored as
-- <member id>/<random name>. There is no update policy, so a file cannot be
-- swapped for a different one after it has been approved.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('learning', 'learning', FALSE, 104857600, ARRAY[
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/x-wav'
])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION learning_file_in_use(path TEXT, published_only BOOLEAN)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM learning_resources
    WHERE file_paths @> ARRAY[path] AND (NOT published_only OR status = 'published')
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

DROP POLICY IF EXISTS "learning_files_select" ON storage.objects;
DROP POLICY IF EXISTS "learning_files_insert" ON storage.objects;
DROP POLICY IF EXISTS "learning_files_delete" ON storage.objects;

CREATE POLICY "learning_files_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'learning' AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR is_admin()
    OR (is_approved_member() AND learning_file_in_use(name, TRUE))
  ));

CREATE POLICY "learning_files_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'learning' AND (storage.foldername(name))[1] = auth.uid()::text AND is_approved_member());

-- Only files nothing refers to any more, so tidying up can never break a page.
CREATE POLICY "learning_files_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'learning'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR is_admin())
    AND NOT learning_file_in_use(name, FALSE));
