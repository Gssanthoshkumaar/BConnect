import { readdir, readFile } from 'node:fs/promises'

// Structural checks that run without a database. Behavioural checks (RLS,
// grants, RPCs) run against a real Postgres in scripts/test-db.mjs.
const migrations = [
  {
    file: 'supabase/migrations/20260814163946_bconnect_security_baseline.sql',
    required: ['enable row level security', 'donor_directory'],
  },
  {
    file: 'supabase/migrations/20260814172516_pilot_coordination.sql',
    required: ['pilot_organizations', 'coordinator_memberships', 'request_consents', 'match_approvals', 'request_audit_log', 'enable row level security'],
  },
  {
    file: 'supabase/migrations/20261123120000_audit_remediation.sql',
    required: [
      'function public.create_pilot_request',
      'revoke insert on public.blood_requests from authenticated',
      'required_by timestamptz',
      'profiles_blood_group_valid',
      'bind_profile_email_to_identity',
      'notifications_update_self',
      'supabase_realtime',
      'coordinator_match_ready',
    ],
    forbidden: ['grant insert on public.notifications', "with check (auth.role() = 'authenticated')"],
  },
  {
    file: 'supabase/migrations/20261123130000_foreign_key_indexes.sql',
    required: ['create index if not exists'],
    forbidden: ['drop ', 'grant ', 'revoke '],
  },
  {
    file: 'supabase/migrations/20261123140000_directory_opt_in.sql',
    required: ["using (availability = 'available' or user_id = (select auth.uid()))"],
    forbidden: ['using (true)'],
  },
  {
    file: 'supabase/migrations/20261124100000_second_pass_hardening.sql',
    required: [
      "alter column availability set default 'unavailable'",
      'profiles_reset_verification',
      '@no-email.invalid',
      'expires_at is null or expires_at > now()',
      'revoke insert on public.organization_applications from authenticated',
      'pg_advisory_xact_lock',
      'blood_requests_rate_limit',
      'blood_requests_stamp_times',
    ],
    forbidden: ['using (true)', "default 'available'", "'o+')"],
  },
  {
    file: 'supabase/migrations/20261124150000_privacy_rights_and_mfa.sql',
    required: [
      'function public.export_my_data()',
      'function public.delete_my_account()',
      'function public.is_active_coordinator(p_organization_id uuid)',
      "auth.jwt() ->> 'aal'), '') = 'aal2'",
      'revoke all on function public.export_my_data() from public, anon',
      'revoke all on function public.delete_my_account() from public, anon',
      'revoke all on function public.is_active_coordinator(uuid) from public, anon',
      'set search_path = public, pg_temp',
      'if uid is null then',
      'alter policy blood_requests_read_requester_or_coordinator',
      'function public.session_meets_mfa()',
      'as restrictive for all to authenticated',
      'auth.mfa_factors',
      'function public.create_pilot_request(',
      'a partner hospital has records of a request you made',
    ],
    forbidden: ['using (true)', 'grant all', 'to anon', 'drop policy', 'drop table'],
  },
  {
    file: 'supabase/migrations/20261125100000_person_to_person_requests.sql',
    required: [
      'function public.send_donation_request(',
      'function public.respond_to_donation_request(',
      'function public.get_donation_contacts(',
      'function public.send_donation_message(',
      'public.session_meets_mfa()',
      'pg_advisory_xact_lock',
      'revoke insert, update, delete on public.donation_requests from authenticated',
      'revoke all on function public.p2p_notify(uuid, text, text, text, uuid, uuid) from public, anon, authenticated',
      'case when p.share_address then p.address_line1 else null end',
      'set search_path = public, pg_temp',
      'enable row level security',
    ],
    forbidden: ['using (true)', 'grant all', 'drop policy', 'drop table', 'grant insert on public.donation_messages'],
  },
  {
    file: 'supabase/migrations/20261125120000_p2p_review_fixes.sql',
    required: [
      'function public.send_donation_request(',
      'function public.report_user(',
      "this donor is not available right now. try another donor.",
      'that request is not between you and this person',
      "interval '7 days' < now()",
      'function public.get_donation_contacts(',
      'public.p2p_caller()',
      'set search_path = public, pg_temp',
      'revoke all on function public.report_user(uuid, uuid, text) from public, anon',
    ],
    forbidden: ['you cannot send a request to this person', 'using (true)', 'grant all', 'drop '],
  },
  {
    file: 'supabase/migrations/20261125140000_directory_real_names.sql',
    required: [
      'function public.directory_display_name(',
      'display_name = excluded.display_name',
      'after insert or update of full_name,',
      'set search_path = public, pg_temp',
      'revoke all on function public.directory_display_name(text, uuid) from public, anon',
    ],
    forbidden: ['phone_number', 'email', 'address_line1', 'date_of_birth', 'drop ', 'grant all', 'using (true)'],
  },
  {
    file: 'supabase/migrations/20261125160000_directory_name_whitespace.sql',
    required: [
      'function public.directory_display_name(',
      'regexp_split_to_array(',
      '\\u00a0',
      '\\u3000',
      'set search_path = public, pg_temp',
      'revoke all on function public.directory_display_name(text, uuid) from public, anon',
    ],
    forbidden: ['phone_number', 'email', 'address_line1', 'date_of_birth', 'drop ', 'grant all', 'using (true)', "position(' ' in"],
  },
  {
    file: 'supabase/migrations/20261126100000_directory_full_names.sql',
    required: [
      'function public.directory_display_name(',
      '\\u00a0',
      '\\u3000',
      "'donor ' || left(p_id::text, 8)",
      'set search_path = public, pg_temp',
      'revoke all on function public.directory_display_name(text, uuid) from public, anon',
    ],
    forbidden: ['phone_number', 'email', 'address_line1', 'date_of_birth', 'drop ', 'grant all', 'using (true)'],
  },
  {
    file: 'supabase/migrations/20261126120000_require_complete_profile.sql',
    required: [
      'function public.profile_is_complete()',
      'function public.p2p_caller()',
      'complete your profile first',
      'as restrictive for select to authenticated',
      'public.session_meets_mfa()',
      'set search_path = public, pg_temp',
      'revoke all on function public.p2p_caller() from public, anon, authenticated',
      'revoke all on function public.profile_is_complete() from public, anon',
    ],
    forbidden: ['using (true)', 'grant all', 'drop '],
  },
  {
    file: 'supabase/migrations/20261206100000_ai_quota_alerts_adult_check.sql',
    required: [
      'create table if not exists public.ai_usage',
      'alter table public.ai_usage enable row level security',
      'revoke all on public.ai_usage from anon, authenticated',
      'ai_usage_require_mfa',
      'as restrictive for all to authenticated',
      'function public.consume_ai_quota(',
      'function public.claim_emergency_alert(',
      'function public.enforce_adult_date_of_birth()',
      'public.session_meets_mfa()',
      'public.p2p_caller()',
      'pg_advisory_xact_lock',
      "at time zone 'asia/kolkata'",
      'add column if not exists alerted_at timestamptz',
      'set search_path = public, pg_temp',
      'revoke all on function public.consume_ai_quota(integer) from public, anon',
      'revoke all on function public.claim_emergency_alert(uuid) from public, anon',
      'revoke all on function public.enforce_adult_date_of_birth() from public, anon, authenticated',
      'before insert or update of date_of_birth on public.profiles',
      'donors must be at least 18 years old.',
    ],
    forbidden: ['using (true)', 'grant all', 'drop ', 'to anon', 'grant select on public.ai_usage', 'grant insert', 'grant update'],
  },
  {
    file: 'supabase/migrations/20261207100000_encrypt_contact_details.sql',
    required: [
      'create extension if not exists pgcrypto with schema extensions',
      "vault.create_secret(",
      "from vault.decrypted_secrets",
      "'bconnect_contact_key'",
      'extensions.gen_random_bytes(32)',
      "'cipher-algo=aes256'",
      'add column if not exists phone_enc bytea',
      'add column if not exists address_enc bytea',
      'revoke all on function public.contact_key() from public, anon, authenticated',
      'revoke all on function public.contact_encrypt(text) from public, anon, authenticated',
      'revoke all on function public.contact_decrypt(bytea) from public, anon, authenticated',
      'revoke all on function public.encrypt_profile_contact() from public, anon, authenticated',
      'before insert or update of phone_number on public.profiles',
      'before insert or update of address_line1 on public.profiles',
      'new.phone_number := null',
      'new.address_line1 := null',
      "raw_user_meta_data - 'phone_number'",
      'revoke select (phone_number, address_line1) on public.profiles from authenticated',
      'function public.get_my_contact_details()',
      'revoke all on function public.get_my_contact_details() from public, anon',
      'public.session_meets_mfa()',
      'p.phone_enc is not null',
      'case when p.share_address then public.contact_decrypt(p.address_enc) else null end',
      "- 'phone_enc' - 'address_enc'",
      "notify pgrst, 'reload schema'",
      'revoke select (phone_enc, address_enc), insert (phone_enc, address_enc), update (phone_enc, address_enc)',
      'set search_path = public, pg_temp',
    ],
    // The key is made inside the database; it must never appear in this file.
    forbidden: ['using (true)', 'grant all', 'drop ', 'to anon', 'grant select', 'grant insert', 'grant update', 'security invoker', 'pgp_sym_encrypt(btrim(p_value), \'', 'decode('],
  },
  {
    file: 'supabase/migrations/20261208100000_more_requests_at_once.sql',
    // Only the two limits change; every other check of the function stays.
    required: [
      'create or replace function public.send_donation_request(',
      'security definer',
      'set search_path = public, pg_temp',
      'public.p2p_caller()',
      "status = 'pending') >= 30 then",
      "interval '24 hours') >= 50 then",
      'pg_advisory_xact_lock(',
      'you already have an open request with this donor',
      'from public.user_blocks',
      "where user_id = p_donor_id and availability = 'available'",
      'revoke all on function public.send_donation_request(uuid, text, integer, text, text, timestamptz, text, uuid) from public, anon',
    ],
    forbidden: ['using (true)', 'grant all', 'drop ', 'to anon', 'grant select', 'grant insert', 'grant update', 'security invoker', 'alter table'],
  },
]

const files = await readdir('supabase/migrations')
const misnamed = files.filter((name) => !/^\d{14}_[a-z0-9_]+\.sql$/.test(name))
if (misnamed.length) throw new Error(`Migrations must be named <14-digit timestamp>_<name>.sql: ${misnamed.join(', ')}`)
const known = new Set(migrations.map((m) => m.file.split('/').pop()))
const unchecked = files.filter((name) => !known.has(name))
if (unchecked.length) throw new Error(`Add verification rules for new migrations: ${unchecked.join(', ')}`)

for (const migration of migrations) {
  const contents = (await readFile(migration.file, 'utf8')).toLowerCase()
  const missing = migration.required.filter((term) => !contents.includes(term))
  if (missing.length) throw new Error(`${migration.file} is missing required safeguards: ${missing.join(', ')}`)
  const present = (migration.forbidden || []).filter((term) => contents.includes(term))
  if (present.length) throw new Error(`${migration.file} contains forbidden statements: ${present.join(', ')}`)
  console.log(`verified ${migration.file}`)
}
