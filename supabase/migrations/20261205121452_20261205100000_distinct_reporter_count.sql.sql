/*
# Count distinct people, not reports, on the radar

1. Plain-English explanation
   Until now `radar_summary.report_count` was `count(*)` — raw report rows.
   One person re-submitting the same artifact inflated the count, so the
   k >= 3 threshold and the "{count} membres" headline did not actually
   measure distinct community members. This migration adds a privacy-safe
   reporter pseudonym: the app generates a random per-install ID, sends it
   with each report, and the server stores only `reporter_hash` — an HMAC
   of (artifact hash + reporter key + server pepper). The hash is bound to
   the artifact, so the same person reporting two different scams produces
   two unrelated values; without the pepper it cannot be reversed or
   linked across artifacts. `report_count` becomes
   `count(DISTINCT reporter_hash)`, and the app's existing k >= 3 gate now
   genuinely means "3 different people".

   Rows written before this migration (and synthetic demo rows, which send
   no reporter key) have `reporter_hash = NULL`; the view counts each of
   those rows as one distinct reporter via `COALESCE(reporter_hash,
   id::text)`, preserving prior threshold behaviour for legacy data.

2. Modified Tables / Functions / Views
   - `scam_reports` gains `reporter_hash text` (nullable; no index needed —
     lookups always go through artifact_hash first).
   - `submit_scam_report(...)` gains `p_reporter_key text DEFAULT NULL`
     (the previous 9-argument version is dropped and replaced by a
     10-argument one; parameter order keeps p_lat/p_lon last).
   - `radar_summary` is recreated with `report_count` =
     `count(DISTINCT COALESCE(reporter_hash, id::text))`.

3. Security changes
   - `reporter_hash` is a peppered HMAC: not reversible, not linkable
     across artifacts, and pruned with its report row by the existing
     90-day retention job (it lives on scam_reports).
   - No new grants: scam_reports SELECT stays public-read (the hash is a
     pseudonym inside an already-public aggregate view), INSERT still only
     via the security-definer function.
   - Function privileges unchanged: EXECUTE stays with anon,
     authenticated; revoked from PUBLIC.
*/

ALTER TABLE scam_reports ADD COLUMN IF NOT EXISTS reporter_hash text;

DROP FUNCTION IF EXISTS submit_scam_report(text, text, text, text, text, text, boolean, double precision, double precision);

CREATE FUNCTION submit_scam_report(
  p_kind text,
  p_artifact_key text,
  p_template_key text DEFAULT NULL,
  p_root_domain text DEFAULT NULL,
  p_region text DEFAULT NULL,
  p_risk text DEFAULT NULL,
  p_synthetic boolean DEFAULT false,
  p_reporter_key text DEFAULT NULL,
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
  v_rhash text;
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
  -- Reporter pseudonym bound to THIS artifact: hmac(artifact_hash:reporter_key).
  -- Same person + same scam = same value (counts once); same person +
  -- different scam = unrelated value; no pepper, no linkage.
  v_rhash := CASE
    WHEN p_reporter_key IS NOT NULL AND char_length(p_reporter_key) BETWEEN 8 AND 128
      THEN encode(extensions.hmac(v_hash || ':' || p_reporter_key, v_pepper, 'sha256'), 'hex')
    ELSE NULL
  END;

  INSERT INTO scam_reports (artifact_hash, artifact_kind, root_domain, region, risk, synthetic, template_hash, reporter_hash)
  VALUES (v_hash, p_kind, p_root_domain, p_region, p_risk, p_synthetic, v_thash, v_rhash);

  IF p_lat IS NOT NULL AND p_lon IS NOT NULL
     AND p_lat BETWEEN -90 AND 90 AND p_lon BETWEEN -180 AND 180 THEN
    INSERT INTO report_locations (artifact_hash, lat, lon, synthetic)
    VALUES (v_hash, p_lat, p_lon, p_synthetic);
  END IF;

  RETURN v_hash;
END;
$$;

REVOKE EXECUTE ON FUNCTION submit_scam_report(text, text, text, text, text, text, boolean, text, double precision, double precision) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION submit_scam_report(text, text, text, text, text, text, boolean, text, double precision, double precision) TO anon, authenticated;

CREATE OR REPLACE VIEW radar_summary
WITH (security_invoker = true) AS
SELECT
  artifact_hash,
  max(artifact_kind) AS artifact_kind,
  (array_agg(region ORDER BY created_at DESC))[1] AS region,
  count(DISTINCT COALESCE(reporter_hash, id::text)) AS report_count,
  max(created_at) AS last_reported_at
FROM scam_reports
GROUP BY artifact_hash;

GRANT SELECT ON radar_summary TO anon, authenticated;
