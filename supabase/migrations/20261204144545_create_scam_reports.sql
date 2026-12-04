/*
# Create scam_reports table (collective threat radar)

1. Plain-English explanation
   Stores ONE anonymized community report per submission for the TCS Vigie
   threat radar. Reports contain NO personal data: only a salted SHA-256 hash
   of the attacker artifact (creditor IBAN + normalized payee name, or root
   domain, or coarse parking zone), the artifact kind, an optional Swiss
   canton label chosen by the user, and the risk tier at report time.
   This satisfies the k >= 3 aggregation rule: the app only shows a public
   warning when at least 3 distinct reports share the same artifact hash.

2. New Tables
   - `scam_reports`
     - `id` (uuid, primary key, default gen_random_uuid())
     - `artifact_hash` (text, not null) - salted SHA-256 of anonymized attacker artifact
     - `artifact_kind` (text, not null) - 'qr_bill' | 'parking_url' | 'url' | 'sms' | 'voice' | 'text'
     - `root_domain` (text, nullable) - normalized root domain when applicable
     - `region` (text, nullable) - coarse user-chosen region label (e.g. 'Vaud')
     - `risk` (text, nullable) - risk tier at report time ('low' | 'uncertain' | 'high')
     - `created_at` (timestamptz, default now())

3. Security
   - Enable RLS on `scam_reports`.
   - No sign-in in this app: all policies target `anon, authenticated`.
   - SELECT: public read (the radar is intentionally shared, already anonymized).
   - INSERT: allow inserts where artifact_hash is a 64-char hex string and
     artifact_kind is one of the allowed kinds (server-enforced validation).
   - UPDATE/DELETE: not permitted by anyone (reports are immutable).

4. Grants
   - GRANT SELECT, INSERT on `scam_reports` to `anon, authenticated`
     (only the verbs the app uses).

5. Indexes
   - Index on `artifact_hash` + `created_at` for fast k >= 3 count queries.
*/

CREATE TABLE IF NOT EXISTS scam_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_hash text NOT NULL,
  artifact_kind text NOT NULL CHECK (artifact_kind IN ('qr_bill','parking_url','url','sms','voice','text')),
  root_domain text,
  region text,
  risk text CHECK (risk IN ('low','uncertain','high')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scam_reports_hash ON scam_reports (artifact_hash, created_at DESC);

ALTER TABLE scam_reports ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON scam_reports TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read anonymized reports" ON scam_reports;
CREATE POLICY "Anyone can read anonymized reports"
ON scam_reports FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can submit anonymized report" ON scam_reports;
CREATE POLICY "Anyone can submit anonymized report"
ON scam_reports FOR INSERT
TO anon, authenticated
WITH CHECK (
  char_length(artifact_hash) = 64
  AND artifact_hash ~ '^[0-9a-f]{64}$'
);
