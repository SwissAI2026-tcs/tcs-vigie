/*
# Admin triage, data workbench and temporary payment-provider alerts

1. Modified Tables
- `scam_reports`
  - `status` text NOT NULL DEFAULT 'new' — admin triage state
    (allowed: new | reviewing | confirmed | dismissed).
  - `notes` text — free-form admin notes (admins only write; never user-facing).
  - `synthetic` boolean NOT NULL DEFAULT false — marks seeded demo rows created
    by the admin Data Workbench so they can be filtered/reset independently.
  - CHECK constraint on `status`.

2. New Tables
- `provider_alerts` — temporary admin-issued advisory alerts targeting payment
  providers / payment rails (FR-5.3 / FR-5.4 of the PRD).
  - `id` uuid primary key default gen_random_uuid()
  - `provider_name` text NOT NULL — display name (e.g. "Example Pay").
  - `match_type` text NOT NULL CHECK (domain | iid) — what the alert matches on.
  - `match_value` text NOT NULL — root domain ("parking-example.ch") or 5-digit IID.
  - `region` text — optional region id (NULL = nationwide).
  - `severity` text NOT NULL CHECK (info | warning | high), default 'warning'.
  - `reason` text NOT NULL — plain-language advisory shown to users.
  - `expires_at` timestamptz NOT NULL — advisory automatically ignored after this.
  - `active` boolean NOT NULL DEFAULT true — admin on/off toggle.
  - `created_at` timestamptz default now().
  - Index on (active, expires_at) for fast active-alert lookups.

3. Security
- RLS enabled on `provider_alerts`.
- Public app (no sign-in for users): anyone may READ rows, but the API-level
  reads filter `active AND expires_at > now()` — expired alerts never apply.
  - Policies TO anon, authenticated:
    - SELECT: USING (true) — row visibility is safe (no PII in this table);
      expiry is enforced in queries and additionally at scan time.
    - INSERT/UPDATE/DELETE: allowlisted admins only via
      `EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())`.
- `scam_reports` gains a new UPDATE policy: allowlisted admins only, scoped to
  the columns `status` and `notes` via a column-level GRANT, so triage cannot
  touch report content (and content columns stay immutable to everyone).
- Grants: SELECT/INSERT on scam_reports unchanged for anon+authenticated;
  UPDATE (status, notes) granted to authenticated only (admin sessions).
  provider_alerts: SELECT to anon+authenticated; INSERT/UPDATE/DELETE to
  authenticated only.

4. Notes
- No data is dropped or removed; fully idempotent (IF EXISTS / IF NOT EXISTS).
*/

ALTER TABLE scam_reports
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS synthetic boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'scam_reports_status_check'
  ) THEN
    ALTER TABLE scam_reports
      ADD CONSTRAINT scam_reports_status_check
      CHECK (status IN ('new', 'reviewing', 'confirmed', 'dismissed'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS provider_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_name text NOT NULL,
  match_type text NOT NULL CHECK (match_type IN ('domain', 'iid')),
  match_value text NOT NULL,
  region text,
  severity text NOT NULL DEFAULT 'warning' CHECK (severity IN ('info', 'warning', 'high')),
  reason text NOT NULL,
  expires_at timestamptz NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS provider_alerts_active_idx
  ON provider_alerts (active, expires_at);

ALTER TABLE provider_alerts ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON provider_alerts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON provider_alerts TO authenticated, service_role;

DROP POLICY IF EXISTS "Public can read provider alerts" ON provider_alerts;
CREATE POLICY "Public can read provider alerts"
ON provider_alerts FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can create provider alerts" ON provider_alerts;
CREATE POLICY "Admins can create provider alerts"
ON provider_alerts FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);

DROP POLICY IF EXISTS "Admins can update provider alerts" ON provider_alerts;
CREATE POLICY "Admins can update provider alerts"
ON provider_alerts FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);

DROP POLICY IF EXISTS "Admins can delete provider alerts" ON provider_alerts;
CREATE POLICY "Admins can delete provider alerts"
ON provider_alerts FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);

DROP POLICY IF EXISTS "Admins can triage reports" ON scam_reports;
CREATE POLICY "Admins can triage reports"
ON scam_reports FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);

GRANT UPDATE (status, notes) ON scam_reports TO authenticated;
