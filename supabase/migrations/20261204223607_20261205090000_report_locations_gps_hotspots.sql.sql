/*
# Exact GPS locations for hotspot analysis (admin-only) + radar inputs

1. Plain-English explanation
   When a user scans and reports a scam, the app may now also send the exact
   GPS position (with the user's permission, on every scan kind — not just
   parking). Exact coordinates are sensitive, so they are stored in a NEW
   dedicated table that the public CANNOT read: only allowlisted admins can
   read them, and only via their signed-in admin account. Public statistics
   (radar map, feed) remain aggregated at canton level exactly as before.
   The 90-day retention job now also prunes old coordinates, so precise
   locations never outlive the raw report they belong to.

2. New Tables
   - `report_locations`
     - `id` (uuid, primary key, default gen_random_uuid())
     - `artifact_hash` (text, not null) - pseudonymized artifact fingerprint,
       same value as the matching scam_reports row; no identifier of the user
     - `lat`, `lon` (double precision, not null) - exact scan location
     - `synthetic` (boolean, default false) - demo-data marker
     - `created_at` (timestamptz, default now())

3. Modified Tables / Functions
   - `submit_scam_report(...)` gains optional `p_lat`, `p_lon` parameters and
     writes one report_locations row when both are present. The previous
     7-argument version is dropped and replaced by the 9-argument one.
   - `retention_archive_and_prune()` additionally deletes report_locations
     rows older than 90 days (same daily schedule as before).

4. Security changes
   - RLS enabled on `report_locations`; NO INSERT/UPDATE/DELETE grant to
     anon/authenticated — the security-definer function is the only writer.
   - SELECT granted to `authenticated` only, restricted by policy to emails
     in the admin allowlist (same pattern as provider alerts).
   - No public read: exact coordinates never leave the admin context.
*/
CREATE TABLE IF NOT EXISTS report_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  artifact_hash text NOT NULL,
  lat double precision NOT NULL,
  lon double precision NOT NULL,
  synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_report_locations_hash ON report_locations (artifact_hash, created_at DESC);

ALTER TABLE report_locations ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON report_locations TO authenticated;

DROP POLICY IF EXISTS "Admins read report locations" ON report_locations;
CREATE POLICY "Admins read report locations"
ON report_locations FOR SELECT
TO authenticated
USING (EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email()));

DROP FUNCTION IF EXISTS submit_scam_report(text, text, text, text, text, text, boolean);

CREATE OR REPLACE FUNCTION submit_scam_report(
  p_kind text,
  p_artifact_key text,
  p_template_key text DEFAULT NULL,
  p_root_domain text DEFAULT NULL,
  p_region text DEFAULT NULL,
  p_risk text DEFAULT NULL,
  p_synthetic boolean DEFAULT false,
  p_lat double precision DEFAULT NULL,
  p_lon double precision DEFAULT NULL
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

  IF p_lat IS NOT NULL AND p_lon IS NOT NULL
     AND p_lat BETWEEN -90 AND 90 AND p_lon BETWEEN -180 AND 180 THEN
    INSERT INTO report_locations (artifact_hash, lat, lon, synthetic)
    VALUES (v_hash, p_lat, p_lon, p_synthetic);
  END IF;

  RETURN v_hash;
END;
$$;

REVOKE EXECUTE ON FUNCTION submit_scam_report(text, text, text, text, text, text, boolean, double precision, double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION submit_scam_report(text, text, text, text, text, text, boolean, double precision, double precision) TO anon, authenticated;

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

  DELETE FROM report_locations WHERE created_at < now() - interval '90 days';
  DELETE FROM scam_reports WHERE created_at < now() - interval '90 days';
END;
$$;
