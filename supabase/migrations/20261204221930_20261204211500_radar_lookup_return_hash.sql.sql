/*
# Return artifact_hash from radar_lookup

1. Plain-English explanation
   The scan result's "download evidence" sheet includes the pseudonymized
   artifact fingerprint so a user can cross-reference a report with TCS.
   Since hashing moved server-side, the radar_lookup function now also
   returns the hash it computed. This is the pseudonym only — it cannot be
   turned back into an IBAN, domain, or message without the server pepper.

2. Modified Functions
   - `radar_lookup(p_artifact_key)`: RETURN TABLE gains `artifact_hash text`;
     the previous signature is dropped first (Postgres cannot change a
     function's return type in place).

3. Security changes
   - Function body, privileges, and SECURITY DEFINER settings unchanged
     (EXECUTE stays with anon, authenticated; revoked from PUBLIC).
*/
CREATE OR REPLACE FUNCTION radar_lookup(p_artifact_key text)
RETURNS TABLE (report_count bigint, artifact_kind text, region text, last_reported_at timestamptz, artifact_hash text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT r.report_count, r.artifact_kind, r.region, r.last_reported_at, r.artifact_hash
  FROM radar_summary r
  WHERE r.artifact_hash = encode(extensions.hmac(p_artifact_key, artifact_pepper(), 'sha256'), 'hex')
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION radar_lookup(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION radar_lookup(text) TO anon, authenticated;
