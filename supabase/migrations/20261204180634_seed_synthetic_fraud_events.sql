/*
# Seed synthetic Swiss fraud events for the radar demo

1. Purpose
- Populates `scam_reports` with ~150 fully anonymized, synthetic (invented)
  fraud reports so the Collective Threat Radar shows realistic history,
  regional spread and campaign clusters that cross the k >= 3 threshold.
- All rows are marked `synthetic = true` so the Admin Data Workbench can
  reset them without touching real user reports.
- Artifact hashes are SHA-256 of synthetic attacker artifacts (IBAN+name,
  root domain). No real PII — all creditors/domains are invented.

2. Data shape
- 12 synthetic campaigns: 4 qr_bill, 4 parking_qr/url, 2 sms, 2 voice.
- Each campaign has 8–20 reports spread over the last 30 days across
  Swiss regions, so most campaigns exceed k >= 3.

3. Security
- INSERT only; no schema change; idempotent (skips if synthetic rows exist).
*/

DO $$
DECLARE
  rec record;
  hash_src text;
  report_count int;
  i int;
  off_hours int;
  root_domain text;
BEGIN
  IF (SELECT count(*) FROM scam_reports WHERE synthetic) > 0 THEN
    RETURN; -- already seeded
  END IF;

  FOR rec IN
    SELECT * FROM (VALUES
      ('qr_bill','qr:CH4430000999123456789:MEIERPARKINGAG','vaud','high'),
      ('qr_bill','qr:CH9209000000912345678:SWISSUTILITESSA','berne','high'),
      ('qr_bill','qr:CH2100700011109998887:TELECOMPLUSDIGITAL','zurich','high'),
      ('qr_bill','qr:CH5604835012345678901:MAIRIEFACTURES','geneve','uncertain'),
      ('parking_url','url:pay-lausanne-zoneSecure.ch','vaud','high'),
      ('url','url:postfacture-paiementexpress.ch','geneve','high'),
      ('parking_url','url:parkhere-zurichpay.ch','zurich','high'),
      ('url','url:twint-sicherheit-verifizieren.ch','berne','high'),
      ('sms','msg:ch-3mobile-verify','ticino','uncertain'),
      ('sms','msg:customs-sms-refund','valais','uncertain'),
      ('voice','msg:vishing-bank-callback','fribourg','high'),
      ('voice','msg:vishing-police-fine','neuchatel','high')
    ) AS t(kind, key, region, risk)
  LOOP
    hash_src := 'tcs-vigie-radar-v1|' || rec.key;
    root_domain := CASE WHEN rec.key LIKE 'url:%' THEN split_part(rec.key, ':', 2) ELSE NULL END;
    report_count := 8 + floor(random() * 13)::int;

    FOR i IN 1..report_count LOOP
      off_hours := floor(random() * 720)::int; -- within last 30 days
      INSERT INTO scam_reports (artifact_hash, artifact_kind, root_domain, region, risk, created_at, synthetic)
      VALUES (
        encode(digest(hash_src || ':' || i::text, 'sha256'), 'hex'),
        rec.kind,
        root_domain,
        rec.region,
        rec.risk,
        now() - (off_hours || ' hours')::interval,
        true
      );
    END LOOP;
  END LOOP;
END $$;
