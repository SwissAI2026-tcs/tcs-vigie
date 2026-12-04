/*
# Admin allowlist + admin moderation rights

1. Plain-English explanation
   Adds a hidden administrator area. Only people whose e-mail is on the
   `admin_allowlist` can create an account and moderate reports. Everyone
   else keeps using the app anonymously as before. The allowlist contains
   the 5 admin e-mails provided by the team. A database trigger blocks
   sign-up attempts from any other e-mail, so the guard is enforced
   server-side, not just hidden in the UI.

2. New Tables
   - `admin_allowlist`
     - `email` (text, primary key) - e-mail allowed to register as admin
     - `created_at` (timestamptz, default now())
   Seeded with: ludovic.claude54@gmail.com, anat@finoptimasolutions.ai,
   michael@mullins.ch, osmangokturk44@gmail.com, sebjaiovi@gmail.com

3. Security changes
   - RLS enabled on `admin_allowlist`.
   - GRANT SELECT on `admin_allowlist` to `authenticated`.
   - Policy: an authenticated user can only see their OWN allowlist entry
     (email match via auth.email()).
   - New policies on `scam_reports`:
     - "Admins can read all reports" (SELECT for authenticated admins)
     - "Admins can delete false reports" (DELETE for authenticated admins)
     Admin test: EXISTS on allowlist matching auth.email().
   - SECURITY DEFINER trigger `reject_non_admin_signup()` on auth.users
     INSERT: rejects sign-ups from e-mails not on the allowlist (run by
     the service role at signup, not exposed to clients).

4. Notes
   - Reports remain publicly readable (intentional, anonymized data).
   - No passwords or user rows are inserted here; admins create their own
     password on first registration at the hidden /admin page.
*/

CREATE TABLE IF NOT EXISTS admin_allowlist (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO admin_allowlist (email) VALUES
  ('ludovic.claude54@gmail.com'),
  ('anat@finoptimasolutions.ai'),
  ('michael@mullins.ch'),
  ('osmangokturk44@gmail.com'),
  ('sebjaiovi@gmail.com')
ON CONFLICT (email) DO NOTHING;

ALTER TABLE admin_allowlist ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON admin_allowlist TO authenticated;

DROP POLICY IF EXISTS "Users can view own allowlist entry" ON admin_allowlist;
CREATE POLICY "Users can view own allowlist entry"
ON admin_allowlist FOR SELECT
TO authenticated
USING (auth.email() = email);

DROP POLICY IF EXISTS "Admins can read all reports" ON scam_reports;
CREATE POLICY "Admins can read all reports"
ON scam_reports FOR SELECT
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);

DROP POLICY IF EXISTS "Admins can delete false reports" ON scam_reports;
CREATE POLICY "Admins can delete false reports"
ON scam_reports FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);

CREATE OR REPLACE FUNCTION reject_non_admin_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = NEW.email) THEN
    RAISE EXCEPTION 'signup_not_allowed';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
BEFORE INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION reject_non_admin_signup();
