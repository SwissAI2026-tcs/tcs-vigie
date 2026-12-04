/*
# Re-seed synthetic fraud events with shared campaign hashes

1. Purpose
- Corrects the synthetic seed: each campaign's reports must share ONE
  artifact hash so the cluster crosses the k >= 3 collective threshold
  (previously every row had a unique hash, so no cluster formed).
- The per-campaign hash is SHA-256 of the campaign artifact key, matching
  how the client hashes artifacts (`salt|artifactKey`).
- Idempotent: skips if synthetic rows already exist.

2. Security
- INSERT only on scam_reports, all flagged synthetic; no schema change.
*/

DO $$
DECLARE
  rec record;
  hash text;
  report_count int;
  i int;
  off_hours int;
  root_domain text;
BEGIN
  IF (SELECT count(*) FROM scam_reports WHERE synthetic) > 0 THEN
    RETURN;
  END IF;

  FOR rec IN
    SELECT * FROM (VALUES
      ('qr_bill','qr:CH4430000999123456789:MEIERPARKINGAG','vaud','high'),
      ('qr_bill','qr:CH9209000000912345678:SWISSUTILITESSA','berne','high'),
      ('qr_bill','qr:CH2100700011109998887:TELECOMPLUSDIGITAL','zurich','high'),
      ('qr_bill','qr:CH5604835012345678901:MAIRIEFACTURES','geneve','uncertain'),
      ('parking_url','url:pay-lausanne-zonesecure.ch','vaud','high'),
      ('url','url:postfacture-paiementexpress.ch','geneve','high'),
      ('parking_url','url:parkhere-zurichpay.ch','zurich','high'),
      ('url','url:twint-sicherheit-verifizieren.ch','berne','high'),
      ('sms','msg:ch-3mobile-verify','ticino','uncertain'),
      ('sms','msg:customs-sms-refund','valais','uncertain'),
      ('voice','msg:vishing-bank-callback','fribourg','high'),
      ('voice','msg:vishing-police-fine','neuchatel','high')
    ) AS t(kind, key, region, risk)
  LOOP
    hash := encode(digest('tcs-vigie-radar-v1|' || rec.key, 'sha256'), 'hex');
    root_domain := CASE WHEN rec.key LIKE 'url:%' THEN split_part(rec.key, ':', 2) ELSE NULL END;
    report_count := 8 + floor(random() * 13)::int;

    FOR i IN 1..report_count LOOP
      off_hours := floor(random() * 720)::int;
      INSERT INTO scam_reports (artifact_hash, artifact_kind, root_domain, region, risk, created_at, synthetic)
      VALUES (hash, rec.kind, root_domain, rec.region, rec.risk, now() - (off_hours || ' hours')::interval, true);
    END LOOP;
  END LOOP;
END $$;
