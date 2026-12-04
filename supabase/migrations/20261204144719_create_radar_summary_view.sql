/*
# Create radar_summary view (k >= 3 aggregation)

1. Plain-English explanation
   Provides the community threat radar with pre-aggregated, already-anonymized
   counts. Each row is one attacker artifact (salted SHA-256 hash) with how
   many distinct reports it has and when it was last reported. The app only
   displays a warning when report_count >= 3 (k >= 3 rule); the view itself
   simply aggregates, the threshold is applied in the app.

2. New Objects
   - View `radar_summary`
     - `artifact_hash` (text) - anonymized artifact fingerprint
     - `artifact_kind` (text) - kind of artifact
     - `region` (text) - most recent region label reported
     - `report_count` (bigint) - number of reports for this artifact
     - `last_reported_at` (timestamptz) - time of most recent report

3. Security
   - `security_invoker = true` so the view respects RLS on `scam_reports`
     (public read of intentionally anonymous, aggregated data).
   - GRANT SELECT to `anon, authenticated`.
*/

CREATE OR REPLACE VIEW radar_summary
WITH (security_invoker = true) AS
SELECT
  artifact_hash,
  max(artifact_kind) AS artifact_kind,
  (array_agg(region ORDER BY created_at DESC))[1] AS region,
  count(*) AS report_count,
  max(created_at) AS last_reported_at
FROM scam_reports
GROUP BY artifact_hash;

GRANT SELECT ON radar_summary TO anon, authenticated;
