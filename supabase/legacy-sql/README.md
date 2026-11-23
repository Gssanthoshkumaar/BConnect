# Legacy SQL helpers — do not run

These scripts were previously kept in the repository root and pasted into the
Supabase SQL editor by hand. They are superseded by the versioned files in
`supabase/migrations/` and are kept only for historical reference. For a one-step setup use
`supabase/supabase_all_in_one.sql`, which contains everything that is still
needed and none of these.

Several are unsafe on a current database:

- `add_notification_policy.sql` lets any signed-in user insert a notification
  for any other user (forged alerts).
- `supabase_setup.sql` recreates permissive policies that the security baseline
  migration removes.
- `add_required_date_column.sql` adds an untyped text column; the app now uses
  the typed `required_by` column from `20261123120000_audit_remediation.sql`.

If any of these were applied to a hosted project, run `supabase db push` so the
migrations (which drop the legacy policies and revoke the browser grants) are
applied on top.
