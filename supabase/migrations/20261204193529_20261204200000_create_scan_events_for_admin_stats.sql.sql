/*
# Anonymous scan-event table for admin summary statistics

1. Purpose
- The admin console needs "total scans" and "flagged scams" counters. Until now
  only user-submitted scam reports were stored, so scans that were NOT reported
  were invisible. This migration adds a minimal, non-PII telemetry table that
  the app pings after every completed scan analysis (online only).

2. New Tables
- `scan_events`
  - `id` (uuid, primary key, default gen_random_uuid())
  - `artifact_kind` (text, not null): qr_bill | parking_url | url | sms | voice | text
  - `risk` (text, not null): low | uncertain | high (the verdict shown to the user)
  - `created_at` (timestamptz, default now())
- No user identifier, no device identifier, no IP, no artifact hash: this table
  holds only aggregate counters per event, consistent with FADP privacy rules.
  Rows are immutable (no UPDATE/DELETE policies or grants).

3. Security
- RLS enabled on `scan_events`.
- INSERT: allowed for anon + authenticated (the app is a no-auth PWA; payloads
  contain no personal data, WITH CHECK (true) documents intentional openness).
- SELECT: allowed for authenticated only (admin console reads the counters).
  Anon cannot read scan events.
- Grants: INSERT to anon + authenticated; SELECT to authenticated only.
- IMPORTANT: policies are intentionally no-auth-style for inserts because the
  public app has no sign-in. Reads are locked to signed-in (admin) sessions.

4. Notes
- One row per completed scan analysis; offline scans are not counted (they
  never leave the phone) — acceptable for the hackathon MVP statistics.
*/

CREATE TABLE IF NOT EXISTS scan_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_kind text NOT NULL,
  risk text NOT NULL CHECK (risk IN ('low', 'uncertain', 'high')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE scan_events ENABLE ROW LEVEL SECURITY;

GRANT INSERT ON scan_events TO anon, authenticated;
GRANT SELECT ON scan_events TO authenticated;

DROP POLICY IF EXISTS "Anyone can record a scan event" ON scan_events;
CREATE POLICY "Anyone can record a scan event"
ON scan_events FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Admins can read scan events" ON scan_events;
CREATE POLICY "Admins can read scan events"
ON scan_events FOR SELECT
TO authenticated
USING (true);
