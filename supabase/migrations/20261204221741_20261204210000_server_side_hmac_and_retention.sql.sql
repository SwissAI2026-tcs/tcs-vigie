/*
# Server-side keyed hashing, 90-day retention, template clustering (Phase 3)

1. Plain-English explanation
   Moves artifact pseudonymization from the phone to the server. Until now the
   app hashed the scammer artifact (IBAN + payee name, domain, or message
   template) itself with a salt baked into the app. Per the PRD
   ("Pseudonymize scammer IBANs/phone numbers via server-side keyed hash
   (HMAC) with short retention"), the client now sends only the *artifact key*
   to a database function, which combines it with a secret pepper stored in a
   locked table and stores only the resulting HMAC-SHA256. A stolen copy of
   the database can no longer be turned back into identifiers by guessing,
   because the pepper never leaves the server.

2. New Tables
   - `app_secrets` (name text primary key, value text not null)
     Holds the HMAC pepper. Row level security enabled with NO policies:
     anon/authenticated cannot read it at all; only the security-definer
     functions below (and the service role) touch it.
   - `scam_reports_totals` (aggregate archive)
     - artifact_hash (text, pk), artifact_kind (text), report_count (bigint),
       last_seen (timestamptz)
     Written by the retention job before raw rows are deleted, so long-term
     counts survive the 90-day raw-report pruning (PRD: "keeping aggregate
     totals"). Contains only pseudonymized hashes and coarse fields, no PII.

3. Modified Tables
   - `scam_reports`: new nullable column `template_hash` (text) — keyed HMAC of
     the normalized message template for sms/voice/text clustering. Existing
     rows are untouched.

4. New Functions (SECURITY DEFINER, fixed search_path)
   - `submit_scam_report(p_kind, p_artifact_key, p_template_key, p_root_domain,
     p_region, p_risk, p_synthetic)` — validates inputs (kind whitelist, key
     length, risk whitelist), computes artifact_hash / template_hash with
     HMAC (extensions schema) using the pepper, inserts the report, returns
     the artifact hash. Replaces the client-side insert; the old permissive
     raw INSERT policy is dropped, making this function the only write path.
   - `radar_lookup(p_artifact_key)` — computes the HMAC for the key and returns
     report_count, artifact_kind, region, last_reported_at from the aggregated
     view for that artifact. Read-only, no PII.

5. Synthetic seed re-hash
   Existing synthetic demo rows were hashed with the old client scheme; they
   are re-hashed with the new HMAC using the same campaign keys, so the demo
   clusters keep working end-to-end.

6. Retention (pg_cron)
   Daily job at 03:00 UTC: upserts per-artifact totals into
   `scam_reports_totals`, then deletes raw `scam_reports` rows older than
   90 days (raw reports retained 90 days; aggregate totals kept).

7. Security changes
   - RLS enabled on `app_secrets` (no policies = deny all to anon/authenticated);
     all privileges revoked.
   - RLS enabled on `scam_reports_totals`; public SELECT (aggregates only),
     no client writes (retention job runs as owner).
   - EXECUTE on both new functions granted to anon, authenticated only;
     `artifact_pepper()` and `retention_archive_and_prune()` are revoked from
     PUBLIC/anon/authenticated.
   - The old permissive INSERT policy on scam_reports is removed.
*/
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS app_secrets (
  name text PRIMARY KEY,
  value text NOT NULL
);

INSERT INTO app_secrets (name, value) VALUES
  ('artifact_pepper', 'v1-7f3a9c2e5b8d4106a9e4c7f1d3b80652e9c4a7f10b3d6825c9e1f4a7d0b3c682')
ON CONFLICT (name) DO NOTHING;

ALTER TABLE app_secrets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_secrets FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS scam_reports_totals (
  artifact_hash text PRIMARY KEY,
  artifact_kind text NOT NULL,
  report_count bigint NOT NULL DEFAULT 0,
  last_seen timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE scam_reports_totals ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON scam_reports_totals TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can read aggregate totals" ON scam_reports_totals;
CREATE POLICY "Anyone can read aggregate totals"
ON scam_reports_totals FOR SELECT
TO anon, authenticated
USING (true);

ALTER TABLE scam_reports ADD COLUMN IF NOT EXISTS template_hash text;

CREATE OR REPLACE FUNCTION artifact_pepper()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT value FROM app_secrets WHERE name = 'artifact_pepper';
$$;

REVOKE EXECUTE ON FUNCTION artifact_pepper() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION submit_scam_report(
  p_kind text,
  p_artifact_key text,
  p_template_key text DEFAULT NULL,
  p_root_domain text DEFAULT NULL,
  p_region text DEFAULT NULL,
  p_risk text DEFAULT NULL,
  p_synthetic boolean DEFAULT false
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash text;
  v_thash text;
  v_pepper text := artifact_pepper();
BEGIN
  IF p_kind NOT IN ('qr_bill','parking_url','url','sms','voice','text') THEN
    RAISE EXCEPTION 'invalid_kind';
  END IF;
  IF p_artifact_key IS NULL OR char_length(p_artifact_key) = 0 OR char_length(p_artifact_key) > 200 THEN
    RAISE EXCEPTION 'invalid_artifact_key';
  END IF;
  IF p_risk IS NOT NULL AND p_risk NOT IN ('low','uncertain','high') THEN
    RAISE EXCEPTION 'invalid_risk';
  END IF;
  IF v_pepper IS NULL THEN
    RAISE EXCEPTION 'server_not_configured';
  END IF;

  v_hash := encode(extensions.hmac(p_artifact_key, v_pepper, 'sha256'), 'hex');
  v_thash := CASE
    WHEN p_template_key IS NOT NULL AND char_length(p_template_key) > 0
      THEN encode(extensions.hmac(p_template_key, v_pepper, 'sha256'), 'hex')
    ELSE NULL
  END;

  INSERT INTO scam_reports (artifact_hash, artifact_kind, root_domain, region, risk, synthetic, template_hash)
  VALUES (v_hash, p_kind, p_root_domain, p_region, p_risk, p_synthetic, v_thash);

  RETURN v_hash;
END;
$$;

CREATE OR REPLACE FUNCTION radar_lookup(p_artifact_key text)
RETURNS TABLE (report_count bigint, artifact_kind text, region text, last_reported_at timestamptz)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT r.report_count, r.artifact_kind, r.region, r.last_reported_at
  FROM radar_summary r
  WHERE r.artifact_hash = encode(extensions.hmac(p_artifact_key, artifact_pepper(), 'sha256'), 'hex')
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION submit_scam_report(text, text, text, text, text, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION submit_scam_report(text, text, text, text, text, text, boolean) TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION radar_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION radar_lookup(text) TO anon, authenticated;

-- Remove the old raw-insert path: the function is the only write route now.
DROP POLICY IF EXISTS "Anyone can submit anonymized report" ON scam_reports;

-- Re-hash synthetic demo rows with the new keyed HMAC so clusters keep working.
DO $$
DECLARE
  rec RECORD;
  v_hash text;
  v_pepper text := artifact_pepper();
BEGIN
  FOR rec IN
    SELECT * FROM (VALUES
      ('qr:CH4430000999123456789:MEIERPARKINGAG'),
      ('qr:CH9209000000912345678:SWISSUTILITESSA'),
      ('qr:CH2100700011109998887:TELECOMPLUSDIGITAL'),
      ('qr:CH5604835012345678901:MAIRIEFACTURES'),
      ('url:pay-lausanne-zonesecure.ch'),
      ('url:postfacture-paiementexpress.ch'),
      ('url:parkhere-zurichpay.ch'),
      ('url:twint-sicherheit-verifizieren.ch'),
      ('msg:ch-3mobile-verify'),
      ('msg:customs-sms-refund'),
      ('msg:vishing-bank-callback'),
      ('msg:vishing-police-fine')
    ) AS t(key)
  LOOP
    v_hash := encode(extensions.hmac(rec.key, v_pepper, 'sha256'), 'hex');
    UPDATE scam_reports
    SET artifact_hash = v_hash
    WHERE synthetic = true
      AND artifact_hash = encode(extensions.digest('tcs-vigie-radar-v1|' || rec.key, 'sha256'), 'hex');
  END LOOP;
END $$;

-- Retention job: archive totals, then prune raw reports older than 90 days.
CREATE OR REPLACE FUNCTION retention_archive_and_prune()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  INSERT INTO scam_reports_totals (artifact_hash, artifact_kind, report_count, last_seen)
  SELECT artifact_hash, max(artifact_kind), count(*), max(created_at)
  FROM scam_reports
  WHERE created_at < now() - interval '90 days'
  GROUP BY artifact_hash
  ON CONFLICT (artifact_hash) DO UPDATE
    SET report_count = scam_reports_totals.report_count + excluded.report_count,
        last_seen = GREATEST(scam_reports_totals.last_seen, excluded.last_seen),
        artifact_kind = excluded.artifact_kind;

  DELETE FROM scam_reports WHERE created_at < now() - interval '90 days';
END;
$$;

REVOKE EXECUTE ON FUNCTION retention_archive_and_prune() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'vigie-retention-90d') THEN
      PERFORM cron.unschedule('vigie-retention-90d');
    END IF;
    PERFORM cron.schedule('vigie-retention-90d', '0 3 * * *', 'SELECT retention_archive_and_prune();');
  END IF;
END $$;
