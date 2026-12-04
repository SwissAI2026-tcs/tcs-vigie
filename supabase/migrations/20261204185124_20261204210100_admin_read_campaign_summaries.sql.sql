/*
# Allow admins to read all campaign summaries (including unapproved drafts)

1. Purpose
The `/admin` Campaigns tab lists analyst drafts of multilingual campaign
summaries. The first migration only exposed APPROVED summaries to SELECT
(public policy), so admins could not see their own unapproved drafts after
reloading the console. This migration adds an admin-scoped SELECT policy.

2. Security changes
- New SELECT policy on `campaign_summaries` for authenticated users who are on
  the `admin_allowlist` (same email check as the other admin policies). It runs
  IN ADDITION to the public "approved only" policy, so:
  - anon / non-admin authenticated users: approved rows only (unchanged)
  - allowlisted admins: all rows, including drafts with approved = false.

3. Notes
- Idempotent (drop-first policy creation). No data changes, no grants change
  (authenticated already holds SELECT).
*/

DROP POLICY IF EXISTS "Admins read all campaign summaries" ON campaign_summaries;
CREATE POLICY "Admins read all campaign summaries"
ON campaign_summaries FOR SELECT
TO authenticated
USING (
  EXISTS (SELECT 1 FROM admin_allowlist a WHERE a.email = auth.email())
);