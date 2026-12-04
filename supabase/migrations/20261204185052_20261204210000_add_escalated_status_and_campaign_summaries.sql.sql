/*
# Admin Console: escalated triage state + campaign summaries

1. Purpose
The `/admin` Operations & Threat-Intelligence Console (PRD section "Specification
to Add to PRD.md: /admin Operations & Threat-Intelligence Console") needs two
additions that are not yet representable in the database:

- A fifth triage state, `escalated`, so an analyst can flag a report for
  coordination with TCS Livret Cyber Protection / Assista (spec section 2.A,
  "Triage Actions"). The existing CHECK constraint on `scam_reports.status`
  only allows new/reviewing/confirmed/dismissed.
- A table for multilingual campaign summaries drafted with Apertus and approved
  by a human analyst before publication (spec section 2.B, "Apertus Multilingual
  Campaign Drafts" and the human-in-the-loop accountability rule in section 1).

2. Modified tables
- `scam_reports`: the CHECK constraint `scam_reports_status_check` is replaced
  so `status` also accepts `escalated`. No existing rows change; no data is
  dropped or rewritten.

3. New tables
- `campaign_summaries`
  - `id` (uuid, primary key, default gen_random_uuid())
  - `artifact_hash` (text, not null) — the shared pseudonymized artifact hash
    that identifies the campaign cluster (same hash family as `scam_reports.artifact_hash`;
    never any personal data)
  - `lang` (text, not null) — summary language: one of fr/de/it/en
  - `summary` (text, not null) — the analyst-reviewed campaign summary text
  - `approved` (boolean, not null, default false) — only approved summaries are
    eligible for publication to end users
  - `created_by` (uuid, nullable) — the authenticated admin who saved the draft
  - `created_at` (timestamptz, default now())
  - Unique constraint on (`artifact_hash`, `lang`) so each cluster has one
    summary per language; re-saving a draft overwrites the previous draft.

4. Security
- RLS is enabled on `campaign_summaries`.
- Anyone (anon + authenticated) may read only APPROVED summaries — the public
  campaign feed; unapproved drafts stay admin-only.
- INSERT and UPDATE are restricted to allowlisted admins (same
  `admin_allowlist` email check used by the existing triage policies), scoped
  `TO authenticated`. UPDATE additionally keeps the `approved` flag under
  analyst control.
- DELETE restricted to allowlisted admins.
- `scam_reports` UPDATE policy unchanged (admins can already set status/notes);
  the new `escalated` value simply becomes writable through the existing policy
  and the column-level grant on `status`.

5. Grants
- `campaign_summaries`: SELECT to anon + authenticated (approved rows only via
  RLS); INSERT + UPDATE + DELETE to authenticated (admin-gated via RLS).
- No grants on `scam_reports` change: the existing
  `GRANT UPDATE (status, notes) ON scam_reports TO authenticated` already
  covers the new status value.

6. Important notes
- Idempotent: the constraint swap drops and recreates the named CHECK; the
  table creation uses IF NOT EXISTS and the policies drop-first.
- No transaction control statements; no destructive column operations.
*/

-- 1. Allow the 'escalated' triage state on scam_reports
ALTER TABLE scam_reports DROP CONSTRAINT IF EXISTS scam_reports_status_check;
ALTER TABLE scam_reports ADD CONSTRAINT scam_reports_status_check
  CHECK (status = ANY (ARRAY['new'::text, 'reviewing'::text, 'confirmed'::text, 'dismissed'::text, 'escalated'::text]));

-- 2. Campaign summaries (Apertus-drafted, analyst-approved)
CREATE TABLE IF NOT EXISTS campaign_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_hash text NOT NULL,
  lang text NOT NULL CHECK (lang = ANY (ARRAY['fr'::text, 'de'::text, 'it'::text, 'en'::text])),
  summary text NOT NULL,
  approved boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT campaign_summaries_hash_lang_key UNIQUE (artifact_hash, lang)
);

ALTER TABLE campaign_summaries ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON campaign_summaries TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON campaign_summaries TO authenticated;

DROP POLICY IF EXISTS "Public reads approved campaign summaries" ON campaign_summaries;
CREATE POLICY "Public reads approved campaign summaries"
ON campaign_summaries FOR SELECT
TO anon, authenticated
USING (approved = true);

DROP POLICY IF EXISTS "Admins manage campaign summaries" ON campaign_summaries;
CREATE POLICY "Admins manage campaign summaries"
ON campaign_summaries FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);

DROP POLICY IF EXISTS "Admins update campaign summaries" ON campaign_summaries;
CREATE POLICY "Admins update campaign summaries"
ON campaign_summaries FOR UPDATE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);

DROP POLICY IF EXISTS "Admins delete campaign summaries" ON campaign_summaries;
CREATE POLICY "Admins delete campaign summaries"
ON campaign_summaries FOR DELETE
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);