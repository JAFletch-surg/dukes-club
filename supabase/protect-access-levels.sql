-- =============================================================================
-- THE DUKES' CLUB — Stop members changing their own access level
-- =============================================================================
-- Members can edit their own profile row, and before this script that included
-- the columns that decide what they can access. This adds a check to every
-- change to `profiles`, so that only an approved admin or super admin can
-- change these:
--
--   role, approval_status   what the member can access
--   created_at              when the trainee question bank and video trials end
--   member_category         international members have no video trial limit
--   email                   where password reset links are sent
--   id                      whose profile it is
--
-- Editors are not included. They manage content, not members, which matches the
-- Members page.
--
-- Run this whole script in the Supabase SQL Editor. It is safe to run more than
-- once, and nothing else needs to be deployed with it. It ends by listing
-- everyone with admin or editor access: check that you recognise them all.
-- =============================================================================

-- SECURITY DEFINER so that the answer does not depend on who may read profiles.
CREATE OR REPLACE FUNCTION can_manage_members()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('admin', 'super_admin')
      AND approval_status = 'approved'
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public;

-- Must stay SECURITY INVOKER (the default): it relies on current_user being the
-- role that made the change.
CREATE OR REPLACE FUNCTION protect_access_level()
RETURNS trigger AS $$
DECLARE
  changed TEXT;
BEGIN
  -- Sign-up, the site's own server routes and the Supabase dashboard use other
  -- database roles. Requests made with a member's own login use these two.
  IF current_user NOT IN ('anon', 'authenticated') OR can_manage_members() THEN
    RETURN NEW;
  END IF;

  -- Sign-up normally creates the profile. If a member ever creates their own,
  -- it starts from the beginning like any other registration.
  IF TG_OP = 'INSERT' THEN
    NEW.role := 'pending';
    NEW.approval_status := 'pending';
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  -- Saving a profile with these columns unchanged is fine.
  SELECT string_agg(col, ', ') INTO changed
  FROM unnest(ARRAY['role', 'approval_status', 'created_at', 'member_category', 'email', 'id']) AS col
  WHERE to_jsonb(NEW) -> col IS DISTINCT FROM to_jsonb(OLD) -> col;

  IF changed IS NOT NULL THEN
    RAISE EXCEPTION 'Only an admin can change this: %', changed USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS profiles_protect_access_level ON profiles;
CREATE TRIGGER profiles_protect_access_level
  BEFORE INSERT OR UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION protect_access_level();

-- Everyone who can currently reach the admin area.
SELECT full_name, email, role, approval_status, created_at
FROM profiles
WHERE role IN ('admin', 'super_admin', 'editor')
ORDER BY role, full_name;
