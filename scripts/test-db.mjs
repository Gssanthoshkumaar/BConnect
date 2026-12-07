/**
 * B Connect — blood donation coordination for India.
 * Author: mukikabi2003b · flashbytes.dev
 */
// Applies every migration to an in-memory Postgres (PGlite) with a minimal
// Supabase auth stub, then exercises RLS policies, grants, triggers and RPCs
// as real `authenticated` users. Run with `npm run test:db`.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFile(path.join(root, p), 'utf8')
const db = new PGlite({ extensions: { pgcrypto } })
let failures = 0
const ok = (name) => console.log(`PASS ${name}`)
const fail = (name, detail) => { failures++; console.log(`FAIL ${name}: ${detail}`) }

async function expectOk(name, fn) {
  try { const r = await fn(); ok(name); return r } catch (e) { fail(name, e.message) }
}
async function expectError(name, fn, pattern) {
  try { await fn(); fail(name, 'expected an error') } catch (e) {
    if (pattern && !pattern.test(e.message)) fail(name, `unexpected error: ${e.message}`)
    else ok(`${name} (${e.message.split('\n')[0]})`)
  }
}
const asUser = async (uid, fn, claims = {}) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claims', '${JSON.stringify({ sub: uid, role: 'authenticated', aal: 'aal1', ...claims })}', false);`)
  try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`) }
}
// Coordinators act only from a session that passed two-step verification.
const asCoord = (fn) => asUser(COORD, fn, { aal: 'aal2' })
const asAnon = async (fn) => {
  await db.exec(`set role anon; select set_config('request.jwt.claims', '${JSON.stringify({ role: 'anon' })}', false);`)
  try { return await fn() } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`) }
}

const U1 = '11111111-1111-1111-1111-111111111111'
const U2 = '22222222-2222-2222-2222-222222222222'
const U3 = '33333333-3333-3333-3333-333333333333'
const U4 = '44444444-4444-4444-4444-444444444444'
const COORD = '55555555-5555-5555-5555-555555555555'

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  grant usage on schema public to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, factor_type text default 'totp', status text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::json->>'sub', '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::json->>'role' $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated;
  create publication supabase_realtime;
  create schema extensions; create extension pgcrypto with schema extensions;
  -- Supabase Vault stand-in: same names, no key encryption (tests only).
  create schema vault;
  create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
  create view vault.decrypted_secrets as select id, name, secret as decrypted_secret, description from vault.secrets;
  create function vault.create_secret(new_secret text, new_name text default null, new_description text default '') returns uuid
    language sql as $$ insert into vault.secrets (name, secret, description) values (new_name, new_secret, new_description) returning id $$;
  insert into auth.users (id, email) values
    ('${U1}', 'one@example.test'), ('${U2}', 'two@example.test'),
    ('${U3}', 'three@example.test'), ('${U4}', 'four@example.test'), ('${COORD}', 'coord@example.test');
`)

// `--all-in-one` builds the schema from supabase/supabase_all_in_one.sql instead
// of the migration history, then runs every behaviour check below against it.
const ALL_IN_ONE = process.argv.includes('--all-in-one')

if (ALL_IN_ONE) {
  await expectOk('supabase_all_in_one.sql applies', async () => db.exec(await read('supabase/supabase_all_in_one.sql')))
  await expectOk('supabase_all_in_one.sql is re-runnable', async () => db.exec(await read('supabase/supabase_all_in_one.sql')))
  // The same people the migration run starts with, already in their repaired state.
  await db.exec(`
    insert into public.profiles (id, email, full_name, blood_group, city, availability, phone_number, date_of_birth) values
      ('${U1}', 'one@example.test', 'One', 'O+', 'Chennai', 'Available', '+919800000011', '1990-01-01'),
      ('${U2}', 'two@example.test', 'Two', 'B+', 'Chennai', 'Available', '+919800000012', '1991-02-02'),
      ('${U3}', 'three@example.test', 'Three', null, 'Madurai', 'Unavailable', '+919800000013', '1992-03-03');
    insert into public.notifications (user_id, title, body) values ('${U1}', 'Hello', 'First'), ('${U2}', 'Other', 'Second');
  `)
} else {
  await expectOk('baseline migration applies', async () => db.exec(await read('supabase/migrations/20260814163946_bconnect_security_baseline.sql')))

  // Legacy state that may exist on an older deployment.
  await db.exec(`
    insert into public.profiles (id, email, full_name, blood_group, city, availability, phone_number, date_of_birth) values
      ('${U1}', 'one@example.test', 'One', 'O++', 'Chennai', 'Available', '+919800000011', '1990-01-01'),
      ('${U2}', 'two@example.test', 'Two', 'B+', 'Chennai', 'Available', '+919800000012', '1991-02-02'),
      ('${U3}', 'three@example.test', 'Three', 'Q', 'Madurai', 'Available Later', '+919800000013', '1992-03-03');
    insert into public.notifications (user_id, title, body) values ('${U1}', 'Hello', 'First'), ('${U2}', 'Other', 'Second');
  `)
  await expectOk('legacy notification helper applies', async () => db.exec(await read('supabase/legacy-sql/add_notification_policy.sql')))
  await expectOk('pilot coordination migration applies', async () => db.exec(await read('supabase/migrations/20260814172516_pilot_coordination.sql')))
  await expectOk('audit remediation migration applies', async () => db.exec(await read('supabase/migrations/20261123120000_audit_remediation.sql')))
  await expectOk('audit remediation migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261123120000_audit_remediation.sql')))
  await expectOk('foreign key index migration applies', async () => db.exec(await read('supabase/migrations/20261123130000_foreign_key_indexes.sql')))
  await expectOk('directory opt-in migration applies', async () => db.exec(await read('supabase/migrations/20261123140000_directory_opt_in.sql')))
  await expectOk('second-pass hardening migration applies', async () => db.exec(await read('supabase/migrations/20261124100000_second_pass_hardening.sql')))
  await expectOk('second-pass hardening migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261124100000_second_pass_hardening.sql')))
  await expectOk('privacy rights and MFA migration applies', async () => db.exec(await read('supabase/migrations/20261124150000_privacy_rights_and_mfa.sql')))
  await expectOk('privacy rights and MFA migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261124150000_privacy_rights_and_mfa.sql')))
  await expectOk('person-to-person migration applies', async () => db.exec(await read('supabase/migrations/20261125100000_person_to_person_requests.sql')))
  await expectOk('person-to-person migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261125100000_person_to_person_requests.sql')))
  await expectOk('review-fixes migration applies', async () => db.exec(await read('supabase/migrations/20261125120000_p2p_review_fixes.sql')))
  await expectOk('review-fixes migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261125120000_p2p_review_fixes.sql')))
  await expectOk('directory names migration applies', async () => db.exec(await read('supabase/migrations/20261125140000_directory_real_names.sql')))
  await expectOk('directory names migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261125140000_directory_real_names.sql')))
  await expectOk('directory whitespace migration applies', async () => db.exec(await read('supabase/migrations/20261125160000_directory_name_whitespace.sql')))
  await expectOk('directory whitespace migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261125160000_directory_name_whitespace.sql')))
  await expectOk('directory full-names migration applies', async () => db.exec(await read('supabase/migrations/20261126100000_directory_full_names.sql')))
  await expectOk('directory full-names migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261126100000_directory_full_names.sql')))
  await expectOk('complete-profile migration applies', async () => db.exec(await read('supabase/migrations/20261126120000_require_complete_profile.sql')))
  await expectOk('complete-profile migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261126120000_require_complete_profile.sql')))
  await expectOk('AI quota, alert and adult-check migration applies', async () => db.exec(await read('supabase/migrations/20261206100000_ai_quota_alerts_adult_check.sql')))
  await expectOk('AI quota, alert and adult-check migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261206100000_ai_quota_alerts_adult_check.sql')))
  await expectOk('contact encryption migration applies', async () => db.exec(await read('supabase/migrations/20261207100000_encrypt_contact_details.sql')))
  await expectOk('contact encryption migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261207100000_encrypt_contact_details.sql')))
  await expectOk('more-requests migration applies', async () => db.exec(await read('supabase/migrations/20261208100000_more_requests_at_once.sql')))
  await expectOk('more-requests migration is re-runnable', async () => db.exec(await read('supabase/migrations/20261208100000_more_requests_at_once.sql')))
}
const unindexed = await db.query(`select c.conrelid::regclass::text as tbl, a.attname as col from pg_constraint c
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  join pg_class r on r.oid = c.conrelid join pg_namespace n on n.oid = r.relnamespace
  where c.contype = 'f' and n.nspname = 'public'
    and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])`)
unindexed.rows.length === 0 ? ok('every public foreign key is indexed') : fail('every public foreign key is indexed', JSON.stringify(unindexed.rows))

// Data repair
const groups = await db.query(`select id, blood_group, availability from public.profiles order by id`)
const g = Object.fromEntries(groups.rows.map((r) => [r.id, r]))
if (!ALL_IN_ONE) {
  g[U1].blood_group === 'O+' ? ok('O++ repaired to O+') : fail('O++ repaired to O+', g[U1].blood_group)
  g[U3].blood_group === null ? ok('invalid blood group cleared') : fail('invalid blood group cleared', g[U3].blood_group)
  g[U3].availability === 'Unavailable' ? ok('invalid availability normalised') : fail('invalid availability normalised', g[U3].availability)
}
const dir = await db.query(`select user_id, blood_group from public.donor_directory order by user_id`)
dir.rows.some((r) => r.user_id === U3) ? fail('unknown blood group hidden from directory', 'still listed') : ok('unknown blood group hidden from directory')
dir.rows.find((r) => r.user_id === U1)?.blood_group === 'O+' ? ok('directory shows repaired group') : fail('directory shows repaired group', JSON.stringify(dir.rows))
const pol = await db.query(`select policyname from pg_policies where tablename = 'notifications'`)
pol.rows.some((r) => r.policyname.includes('insert')) ? fail('legacy notification insert policy removed', JSON.stringify(pol.rows)) : ok('legacy notification insert policy removed')
const pub = await db.query(`select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications'`)
pub.rows.length ? ok('notifications added to realtime publication') : fail('notifications added to realtime publication', 'missing')

// Profiles
await expectOk('profile insert binds email to identity', () => asUser(U4, () => db.query(`insert into public.profiles (id, email, full_name, blood_group, city, availability, phone_number, date_of_birth) values ('${U4}', 'spoof@evil.test', 'Four', 'AB-', 'Salem', 'Available', '+919800000014', '1993-04-04')`)))
const p4 = await db.query(`select email from public.profiles where id = '${U4}'`)
p4.rows[0]?.email === 'four@example.test' ? ok('spoofed email replaced') : fail('spoofed email replaced', p4.rows[0]?.email)
await expectError('profile rejects O++', () => asUser(U4, () => db.query(`update public.profiles set blood_group = 'O++' where id = '${U4}'`)), /profiles_blood_group_valid/)
await expectError('profile cannot insert for another user', () => asUser(U4, () => db.query(`insert into public.profiles (id, email) values ('${COORD}', 'x@y.z')`)), /row-level security/)
await expectOk('donor can switch availability', () => asUser(U4, () => db.query(`update public.profiles set availability = 'Unavailable' where id = '${U4}'`)))
const hiddenFromOthers = await asUser(U2, () => db.query(`select user_id from public.donor_directory where user_id = '${U4}'`))
hiddenFromOthers.rows.length === 0 ? ok('unavailable donor hidden from other members') : fail('unavailable donor hidden from other members', 'still visible')
const ownRow = await asUser(U4, () => db.query(`select user_id from public.donor_directory where user_id = '${U4}'`))
ownRow.rows.length === 1 ? ok('donor still sees own directory entry') : fail('donor still sees own directory entry', ownRow.rows.length)

// Second pass: verification, defaults and email placeholders
const def = await db.query(`select column_default from information_schema.columns where table_name = 'profiles' and column_name = 'availability'`)
String(def.rows[0]?.column_default).includes("Unavailable") ? ok('new profiles default to Unavailable') : fail('new profiles default to Unavailable', def.rows[0]?.column_default)
await db.exec(`update public.profiles set verified = true where id = '${U2}'`)
await expectOk('donor edits own blood group', () => asUser(U2, () => db.query(`update public.profiles set blood_group = 'O-' where id = '${U2}'`)))
const v2 = await db.query(`select p.verified as profile, d.verified as directory from public.profiles p join public.donor_directory d on d.user_id = p.id where p.id = '${U2}'`)
v2.rows[0]?.profile === false && v2.rows[0]?.directory === false ? ok('self-edited blood group loses partner-reviewed flag') : fail('self-edited blood group loses partner-reviewed flag', JSON.stringify(v2.rows))
await db.exec(`update public.profiles set verified = true, blood_group = 'B+' where id = '${U2}'`)
const v2b = await db.query(`select verified, blood_group from public.profiles where id = '${U2}'`)
v2b.rows[0]?.verified === true && v2b.rows[0]?.blood_group === 'B+' ? ok('operator correction keeps verification') : fail('operator correction keeps verification', JSON.stringify(v2b.rows))
const U6 = '66666666-6666-6666-6666-666666666666'
await db.exec(`insert into auth.users (id, email) values ('${U6}', null)`)
await expectOk('phone-only identity can create a profile', () => asUser(U6, () => db.query(`insert into public.profiles (id, email, full_name) values ('${U6}', 'two@example.test', 'Six')`)))
const p6 = await db.query(`select email, availability from public.profiles where id = '${U6}'`)
p6.rows[0]?.email === `${U6}@no-email.invalid` ? ok('identity without email cannot claim an address') : fail('identity without email cannot claim an address', p6.rows[0]?.email)
p6.rows[0]?.availability === 'Unavailable' ? ok('profile without availability is not listed') : fail('profile without availability is not listed', p6.rows[0]?.availability)

// Directory privacy
await expectOk('directory pseudonymous columns readable', () => asUser(U2, () => db.query(`select user_id, display_name, blood_group, city, availability, verified, donation_count from public.donor_directory`)))
await expectError('directory last_donation_date not readable', () => asUser(U2, () => db.query(`select last_donation_date from public.donor_directory`)), /permission denied/)

// Notifications
const n1 = await asUser(U1, () => db.query(`update public.notifications set status = 'read' where user_id = '${U1}' returning id`))
n1.rows.length === 1 ? ok('user marks own notification read') : fail('user marks own notification read', `${n1.rows.length} rows`)
const n2 = await asUser(U1, () => db.query(`update public.notifications set status = 'read' where user_id = '${U2}' returning id`))
n2.rows.length === 0 ? ok("user cannot touch another user's notification") : fail("user cannot touch another user's notification", `${n2.rows.length} rows`)
await expectError('notification status must be valid', () => asUser(U1, () => db.query(`update public.notifications set status = 'hacked' where user_id = '${U1}'`)), /notifications_status_valid/)
await expectError('browser cannot insert notifications', () => asUser(U1, () => db.query(`insert into public.notifications (user_id, title, body) values ('${U2}', 'Forged', 'x')`)), /permission denied/)
await expectError('browser cannot change notification text', () => asUser(U1, () => db.query(`update public.notifications set body = 'x' where user_id = '${U1}'`)), /permission denied/)

// Requests
await db.exec(`
  insert into public.pilot_organizations (id, legal_name, display_name, city, verification_status) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Verified Hospital Trust', 'Verified Hospital', 'Chennai', 'VERIFIED'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Pending Hospital Trust', 'Pending Hospital', 'Chennai', 'PENDING');
  insert into public.coordinator_memberships (organization_id, user_id, role) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${COORD}', 'COORDINATOR');
`)
const call = (overrides = {}) => {
  const a = {
    org: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', patient: 'AB', group: 'O+', units: 2, hospital: 'City Hospital', city: 'Chennai',
    by: `now() + interval '1 day'`, level: 'HIGH', notes: null, key: null, ...overrides,
  }
  const lit = (v) => (v === null ? 'null' : `'${v}'`)
  return db.query(`select * from public.create_pilot_request(${lit(a.org)}::uuid, ${lit(a.patient)}, ${lit(a.group)}, ${a.units}, ${lit(a.hospital)}, ${lit(a.city)}, ${a.by}, ${lit(a.level)}, ${lit(a.notes)}, 'vitest', ${lit(a.key)}::uuid)`)
}
const KEY = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
const created = await expectOk('RPC creates consent and request atomically', () => asUser(U1, () => call({ key: KEY })))
const req = created?.rows?.[0]
req?.status === 'DRAFT' && req?.required_by && req?.consent_id ? ok('request stored as DRAFT with required_by and consent') : fail('request stored as DRAFT with required_by and consent', JSON.stringify(req))
const again = await asUser(U1, () => call({ key: KEY }))
again.rows[0]?.id === req?.id ? ok('idempotency key returns the same request') : fail('idempotency key returns the same request', JSON.stringify(again.rows[0]))
const consents = await db.query(`select count(*)::int as n from public.request_consents where requester_id = '${U1}'`)
consents.rows[0].n === 1 ? ok('retry did not create a second consent') : fail('retry did not create a second consent', consents.rows[0].n)
const audit = await db.query(`select event_type, actor_id from public.request_audit_log where blood_request_id = '${req?.id}'`)
audit.rows[0]?.actor_id === U1 ? ok('creation is audit-logged with the caller') : fail('creation is audit-logged with the caller', JSON.stringify(audit.rows))
await expectError('duplicate request suppressed', () => asUser(U1, () => call()), /identical request/)
await expectError('past deadline rejected', () => asUser(U1, () => call({ hospital: 'Other Hospital', by: `now() - interval '1 hour'` })), /required date/)
await expectError('invalid blood group rejected', () => asUser(U1, () => call({ hospital: 'Other Hospital', group: 'O++' })), /valid blood group/)
await expectError('units above 10 rejected', () => asUser(U1, () => call({ hospital: 'Other Hospital', units: 11 })), /between 1 and 10/)
await expectError('unverified partner rejected', () => asUser(U1, () => call({ hospital: 'Other Hospital', org: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' })), /verified pilot partner/)
await expectError('oversized notes rejected', () => asUser(U1, () => call({ hospital: 'Other Hospital', notes: 'x'.repeat(501) })), /500 characters/)
await expectError('anonymous caller rejected', () => call(), /Sign in|permission denied/)
const consentsAfter = await db.query(`select count(*)::int as n from public.request_consents where requester_id = '${U1}'`)
consentsAfter.rows[0].n === 1 ? ok('rejected requests left no orphan consent') : fail('rejected requests left no orphan consent', consentsAfter.rows[0].n)
await expectError('direct request insert blocked', () => asUser(U1, () => db.query(`insert into public.blood_requests (requester_id, blood_group, hospital_name, city, status) values ('${U1}', 'O+', 'X Hospital', 'Chennai', 'DRAFT')`)), /permission denied/)
await expectError('direct consent insert blocked', () => asUser(U1, () => db.query(`insert into public.request_consents (requester_id, consent_version) values ('${U1}', 'pilot-v1')`)), /permission denied/)
for (let i = 0; i < 4; i++) await asUser(U2, () => call({ hospital: `Hospital ${i}` }))
await asUser(U2, () => call({ hospital: 'Hospital 4' }))
await expectError('hourly rate limit enforced', () => asUser(U2, () => call({ hospital: 'Hospital 5' })), /Too many requests/)
const visible = await asUser(U2, () => db.query(`select id from public.blood_requests`))
visible.rows.length === 5 ? ok('requester sees only own requests') : fail('requester sees only own requests', visible.rows.length)

// Coordinator readiness
const ready1 = await asUser(U1, () => db.query(`select public.coordinator_match_ready('${req?.id}') as ready`))
ready1.rows[0].ready === false ? ok('non-coordinator readiness is false') : fail('non-coordinator readiness is false', ready1.rows[0].ready)
const noMfaQueue = await asUser(COORD, () => db.query(`select id from public.blood_requests`))
noMfaQueue.rows.length === 0 ? ok('coordinator without two-step login sees no requests') : fail('coordinator without two-step login sees no requests', noMfaQueue.rows.length)
const noMfaReady = await asUser(COORD, () => db.query(`select public.coordinator_match_ready('${req?.id}') as ready`))
noMfaReady.rows[0].ready === false ? ok('coordinator readiness needs two-step login') : fail('coordinator readiness needs two-step login', noMfaReady.rows[0].ready)
const noMfaUpdate = await asUser(COORD, () => db.query(`update public.blood_requests set status = 'REVIEWED' where id = '${req?.id}' returning id`))
noMfaUpdate.rows.length === 0 ? ok('coordinator without two-step login cannot change a request') : fail('coordinator without two-step login cannot change a request', noMfaUpdate.rows.length)
const queue = await asCoord(() => db.query(`select id from public.blood_requests`))
queue.rows.length === 6 ? ok('coordinator sees partner queue') : fail('coordinator sees partner queue', queue.rows.length)
await expectOk('coordinator moves DRAFT to REVIEWED', () => asCoord(() => db.query(`update public.blood_requests set status = 'REVIEWED', reviewed_at = now() where id = '${req?.id}'`)))
const ready2 = await asCoord(() => db.query(`select public.coordinator_match_ready('${req?.id}') as ready`))
ready2.rows[0].ready === false ? ok('readiness false without approved match') : fail('readiness false without approved match', ready2.rows[0].ready)
await expectError('MATCHED blocked without approvals', () => asCoord(() => db.query(`update public.blood_requests set status = 'MATCHED', assigned_donor_id = '${U2}' where id = '${req?.id}'`)), /eligibility review/)
await db.exec(`
  insert into public.donor_eligibility_reviews (id, organization_id, donor_id, status, reviewed_by) values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${U2}', 'APPROVED', '${COORD}');
  insert into public.match_approvals (blood_request_id, donor_id, eligibility_review_id, status, approved_by) values ('${req?.id}', '${U2}', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'APPROVED', '${COORD}');
`)
await expectOk('coordinator records escalation owner without status change', () => asCoord(() => db.query(`update public.blood_requests set escalation_owner = 'Night desk' where id = '${req?.id}'`)))
await expectOk('coordinator assigns donor before matching', () => asCoord(() => db.query(`update public.blood_requests set assigned_donor_id = '${U2}' where id = '${req?.id}'`)))
const reqUpd = await asUser(U1, () => db.query(`update public.blood_requests set status = 'CANCELLED' where id = '${req?.id}' returning id`)).catch((e) => ({ error: e.message }))
reqUpd.error || reqUpd.rows?.length === 0 ? ok('requester cannot change request status') : fail('requester cannot change request status', JSON.stringify(reqUpd))
const ready3 = await asCoord(() => db.query(`select public.coordinator_match_ready('${req?.id}') as ready`))
ready3.rows[0].ready === true ? ok('readiness true once protected approvals exist') : fail('readiness true once protected approvals exist', ready3.rows[0].ready)
await expectOk('MATCHED allowed with approvals', () => asCoord(() => db.query(`update public.blood_requests set status = 'MATCHED', matched_at = '2000-01-01' where id = '${req?.id}'`)))
const stamped = await db.query(`select matched_at > now() - interval '1 minute' as fresh, reviewed_at is not null as reviewed, cancelled_at from public.blood_requests where id = '${req?.id}'`)
stamped.rows[0]?.fresh && stamped.rows[0]?.reviewed ? ok('workflow timestamps come from the database clock') : fail('workflow timestamps come from the database clock', JSON.stringify(stamped.rows))
await expectOk('coordinator edit with forged cancelled_at', () => asCoord(() => db.query(`update public.blood_requests set escalation_owner = 'Day desk', cancelled_at = '2000-01-01' where id = '${req?.id}'`)))
const forged = await db.query(`select cancelled_at from public.blood_requests where id = '${req?.id}'`)
forged.rows[0]?.cancelled_at === null ? ok('client cannot forge stage timestamps') : fail('client cannot forge stage timestamps', JSON.stringify(forged.rows))
await expectError('rate limit also enforced at insert time', () => db.query(`insert into public.blood_requests (requester_id, blood_group, hospital_name, city, status) values ('${U2}', 'O+', 'Bypass Hospital', 'Chennai', 'DRAFT')`), /Too many requests/)

// Contact releases expire
const u2req = await db.query(`select id from public.blood_requests where requester_id = '${U2}' limit 1`)
await db.exec(`
  insert into public.contact_releases (blood_request_id, requester_id, donor_id, requester_phone, donor_phone, release_reason, approved_by, expires_at) values
    ('${req?.id}', '${U1}', '${U2}', '+911', '+912', 'match', '${COORD}', now() + interval '1 day'),
    ('${u2req.rows[0].id}', '${U2}', '${U1}', '+912', '+911', 'match', '${COORD}', now() - interval '1 minute');
`)
const releases = await asUser(U1, () => db.query(`select blood_request_id from public.contact_releases`))
releases.rows.length === 1 && releases.rows[0].blood_request_id === req?.id ? ok('expired contact release hidden, current one visible') : fail('expired contact release hidden, current one visible', JSON.stringify(releases.rows))

// Partner applications
const app = (name) => asUser(U3, () => db.query(`insert into public.organization_applications (applicant_id, legal_name, public_name, city, registration_reference, attestation) values ('${U3}', '${name}', '${name}', 'Madurai', 'REG-123', 'I attest')`))
await expectError('blank application rejected', () => app(' '), /field_limits/)
await app('Hospital One'); await app('Hospital Two'); await app('Hospital Three')
await expectError('pending application cap enforced', () => app('Hospital Four'), /pending partner applications/)
await expectError('applicant cannot set review fields', () => asUser(U4, () => db.query(`insert into public.organization_applications (applicant_id, legal_name, public_name, city, registration_reference, attestation, reviewed_by, reviewed_at) values ('${U4}', 'Forged Trust', 'Forged', 'Salem', 'REG-9', 'I attest', '${COORD}', now())`)), /permission denied/)
await expectOk('applicant can still submit the form fields', () => asUser(U4, () => db.query(`insert into public.organization_applications (applicant_id, legal_name, public_name, city, registration_reference, attestation) values ('${U4}', 'Real Trust', 'Real', 'Salem', 'REG-10', 'I attest')`)))

// Privacy rights: export and erasure
const exported = await expectOk('user exports own data', () => asUser(U1, () => db.query(`select public.export_my_data() as data`)))
const doc = exported?.rows?.[0]?.data
doc?.profile?.email === 'one@example.test' && doc?.blood_requests?.length === 1 && doc?.request_consents?.length === 1
  ? ok('export holds profile, requests and consents') : fail('export holds profile, requests and consents', JSON.stringify(doc)?.slice(0, 200))
doc && !('is_admin' in doc.profile) && !('idempotency_key' in doc.blood_requests[0]) ? ok('export leaves out internal fields') : fail('export leaves out internal fields', 'present')
const shared = JSON.stringify(doc?.contact_releases || [])
shared.includes('+911') && !shared.includes('+912') ? ok("export never includes the other party's phone") : fail("export never includes the other party's phone", shared)
await expectError('anonymous cannot export', () => asAnon(() => db.query(`select public.export_my_data()`)), /permission denied/)
await expectError('anonymous cannot delete an account', () => asAnon(() => db.query(`select public.delete_my_account()`)), /permission denied/)
await expectError('requester with a request in progress cannot delete', () => asUser(U1, () => db.query(`select public.delete_my_account()`)), /request in progress/)
await expectError('active coordinator cannot delete', () => asCoord(() => db.query(`select public.delete_my_account()`)), /active partner coordinator/)
const U7 = '77777777-7777-7777-7777-777777777777'
await db.exec(`insert into auth.users (id, email) values ('${U7}', 'seven@example.test')`)
await asUser(U7, () => db.query(`insert into public.profiles (id, email, full_name, blood_group, city) values ('${U7}', 'seven@example.test', 'Seven', 'A+', 'Trichy')`))
const r7 = await asUser(U7, () => call({ hospital: 'Seven Hospital' }))
await asCoord(() => db.query(`update public.blood_requests set status = 'CANCELLED' where id = '${r7.rows[0].id}'`))
await expectOk('user with only closed requests deletes account', () => asUser(U7, () => db.query(`select public.delete_my_account()`)))
const left = await db.query(`select
  (select count(*) from auth.users where id = '${U7}')::int as identity,
  (select count(*) from public.profiles where id = '${U7}')::int as profile,
  (select count(*) from public.donor_directory where user_id = '${U7}')::int as directory,
  (select count(*) from public.blood_requests where requester_id = '${U7}')::int as requests,
  (select count(*) from public.request_consents where requester_id = '${U7}')::int as consents,
  (select count(*) from public.request_audit_log where blood_request_id = '${r7.rows[0].id}')::int as audit`)
Object.values(left.rows[0]).every((n) => n === 0) ? ok('deletion erases identity, profile, listing, requests and consents') : fail('deletion erases identity, profile, listing, requests and consents', JSON.stringify(left.rows[0]))
await expectOk('applicant without requests deletes account', () => asUser(U3, () => db.query(`select public.delete_my_account()`)))
const apps3 = await db.query(`select count(*)::int as n from public.organization_applications where applicant_id = '${U3}'`)
apps3.rows[0].n === 0 ? ok('deletion removes partner applications') : fail('deletion removes partner applications', apps3.rows[0].n)
const others = await db.query(`select count(*)::int as n from auth.users where id in ('${U1}', '${U2}', '${U4}', '${COORD}', '${U6}')`)
others.rows[0].n === 5 ? ok('deletion touches no other account') : fail('deletion touches no other account', others.rows[0].n)

// Two-step verification is enforced by the database for accounts that have it
const U8 = '88888888-8888-8888-8888-888888888888'
await db.exec(`insert into auth.users (id, email) values ('${U8}', 'eight@example.test')`)
await asUser(U8, () => db.query(`insert into public.profiles (id, email, full_name, blood_group, city) values ('${U8}', 'eight@example.test', 'Eight', 'B-', 'Salem')`))
await db.exec(`insert into auth.mfa_factors (user_id, status) values ('${U8}', 'verified')`)
const pwOnly = await asUser(U8, () => db.query(`select id from public.profiles where id = '${U8}'`))
pwOnly.rows.length === 0 ? ok('password-only session of a two-step account sees no data') : fail('password-only session of a two-step account sees no data', pwOnly.rows.length)
const pwOnlyUpdate = await asUser(U8, () => db.query(`update public.profiles set city = 'Erode' where id = '${U8}' returning id`))
pwOnlyUpdate.rows.length === 0 ? ok('password-only session of a two-step account cannot edit') : fail('password-only session of a two-step account cannot edit', pwOnlyUpdate.rows.length)
await expectError('password-only session cannot export', () => asUser(U8, () => db.query(`select public.export_my_data()`)), /two-step verification code/)
await expectError('password-only session cannot delete the account', () => asUser(U8, () => db.query(`select public.delete_my_account()`)), /two-step verification code/)
const directory = await asUser(U8, () => db.query(`select user_id from public.donor_directory`))
directory.rows.length === 0 ? ok('password-only session cannot browse the directory either') : fail('password-only session cannot browse the directory either', directory.rows.length)
const withCode = await asUser(U8, () => db.query(`select id from public.profiles where id = '${U8}'`), { aal: 'aal2' })
withCode.rows.length === 1 ? ok('the same account sees its data after the code') : fail('the same account sees its data after the code', withCode.rows.length)
await expectError('password-only session cannot create a request', () => asUser(U8, () => call({ hospital: 'Eight Hospital' })), /two-step verification code/)
await expectOk('the same account can create a request after the code', () => asUser(U8, () => call({ hospital: 'Eight Hospital' }), { aal: 'aal2' }))
await db.exec(`delete from public.blood_requests where requester_id = '${U8}'`)
await expectOk('account with the code can delete itself', () => asUser(U8, () => db.query(`select public.delete_my_account()`), { aal: 'aal2' }))

// Request history a partner has reviewed is never erased by self-service deletion
const U9 = '99999999-9999-9999-9999-999999999999'
await db.exec(`insert into auth.users (id, email) values ('${U9}', 'nine@example.test')`)
await asUser(U9, () => db.query(`insert into public.profiles (id, email, full_name, blood_group, city) values ('${U9}', 'nine@example.test', 'Nine', 'O-', 'Vellore')`))
const r9 = await asUser(U9, () => call({ hospital: 'Nine Hospital' }))
await asCoord(() => db.query(`update public.blood_requests set status = 'REVIEWED' where id = '${r9.rows[0].id}'`))
await asCoord(() => db.query(`update public.blood_requests set status = 'CANCELLED' where id = '${r9.rows[0].id}'`))
await expectError('deletion refused once a partner has reviewed a request', () => asUser(U9, () => db.query(`select public.delete_my_account()`)), /partner hospital has records/)
const kept = await db.query(`select
  (select count(*) from auth.users where id = '${U9}')::int as identity,
  (select count(*) from public.blood_requests where id = '${r9.rows[0].id}')::int as request,
  (select count(*) from public.request_audit_log where blood_request_id = '${r9.rows[0].id}')::int as audit`)
kept.rows[0].identity === 1 && kept.rows[0].request === 1 && kept.rows[0].audit >= 3 ? ok('reviewed request and its audit trail are kept') : fail('reviewed request and its audit trail are kept', JSON.stringify(kept.rows[0]))

// Person-to-person requests, contacts, chat, blocks and reports
const P1 = 'a1a1a1a1-0000-4000-8000-000000000001'
const P2 = 'a1a1a1a1-0000-4000-8000-000000000002'
const P3 = 'a1a1a1a1-0000-4000-8000-000000000003'
const DONORS = ['d0d0d0d0-0000-4000-8000-000000000001', 'd0d0d0d0-0000-4000-8000-000000000002', 'd0d0d0d0-0000-4000-8000-000000000003', 'd0d0d0d0-0000-4000-8000-000000000004']
const people = [[P1, 'Priya Raman', 'A+', 'Available'], [P2, 'Kumar Selvam', 'O-', 'Available'], [P3, 'Meena', 'B+', 'Unavailable'],
  ...DONORS.map((id, i) => [id, `Donor ${i}`, 'O+', 'Available'])]
for (const [id, name, group, availability] of people) {
  const email = `p2p-${id}@example.test`
  await db.exec(`insert into auth.users (id, email) values ('${id}', '${email}')`)
  await asUser(id, () => db.query(`insert into public.profiles (id, email, full_name, phone_number, date_of_birth, blood_group, city, availability, address_line1) values ('${id}', '${email}', '${name}', '+9198765${id.slice(-5)}', '1994-05-05', '${group}', 'Chennai', '${availability}', '12 Temple Street')`))
}
const send = (from, to, over = {}) => {
  const a = { group: 'A+', units: 2, hospital: 'Govt Blood Bank', city: 'Chennai', by: `now() + interval '1 day'`, message: 'Please help', key: null, ...over }
  const lit = (v) => (v === null ? 'null' : `'${v}'`)
  return asUser(from, () => db.query(`select * from public.send_donation_request(${lit(to)}::uuid, ${lit(a.group)}, ${a.units}, ${lit(a.hospital)}, ${lit(a.city)}, ${a.by}, ${lit(a.message)}, ${lit(a.key)}::uuid)`), over.claims)
}
const psent = await expectOk('member sends a request to a listed donor', () => send(P1, P2, { key: 'eeeeeeee-0000-4000-8000-000000000001' }))
const pdr = psent?.rows?.[0]
pdr?.status === 'PENDING' && pdr?.requester_name === 'Priya' && pdr?.donor_name === 'Kumar Selvam' ? ok('request is pending with first name and the donor directory name') : fail('request is pending with first name and the donor directory name', JSON.stringify(pdr))
const psameKey = await send(P1, P2, { key: 'eeeeeeee-0000-4000-8000-000000000001' })
psameKey.rows[0]?.id === pdr?.id ? ok('retry with the same key returns the same request') : fail('retry with the same key returns the same request', JSON.stringify(psameKey.rows[0]))
const pn2 = await asUser(P2, () => db.query(`select kind, actor_id, donation_request_id from public.notifications where user_id = '${P2}'`))
pn2.rows.length === 1 && pn2.rows[0].kind === 'REQUEST' && pn2.rows[0].actor_id === P1 ? ok('donor gets a REQUEST alert about the requester') : fail('donor gets a REQUEST alert about the requester', JSON.stringify(pn2.rows))
await expectError('cannot request yourself', () => send(P1, P1), /another donor/)
await expectError('cannot request an unlisted donor', () => send(P1, P3), /not available/)
await expectError('no second open request to the same donor', () => send(P1, P2), /already have an open request/)
await expectError('invalid blood group rejected', () => send(P1, DONORS[0], { group: 'O++' }), /valid blood group/)
await expectError('past deadline rejected', () => send(P1, DONORS[0], { by: `now() - interval '1 hour'` }), /next 30 days/)
await expectError('anonymous cannot send requests', () => asAnon(() => db.query(`select public.send_donation_request('${P2}', 'A+', 1, 'X Hospital', 'Chennai', now() + interval '1 day', null, null)`)), /permission denied/)
await expectError('browser cannot insert requests directly', () => asUser(P1, () => db.query(`insert into public.donation_requests (requester_id, donor_id, blood_group) values ('${P1}', '${DONORS[0]}', 'A+')`)), /permission denied/)
await expectError('browser cannot change request status directly', () => asUser(P2, () => db.query(`update public.donation_requests set status = 'ACCEPTED' where id = '${pdr?.id}'`)), /permission denied/)
const pp3sees = await asUser(P3, () => db.query(`select id from public.donation_requests`))
pp3sees.rows.length === 0 ? ok('outsiders cannot see a request') : fail('outsiders cannot see a request', pp3sees.rows.length)
await expectError('no contact details before acceptance', () => asUser(P1, () => db.query(`select * from public.get_donation_contacts('${pdr?.id}')`)), /only after the donor accepts/)
await expectError('requester cannot answer their own request', () => asUser(P1, () => db.query(`select public.respond_to_donation_request('${pdr?.id}', true)`)), /not found/)
await expectError('no chat before acceptance', () => asUser(P1, () => db.query(`select public.send_donation_message('${pdr?.id}', 'Hello')`)), /only after the donor accepts/)

const paccepted = await expectOk('donor accepts', () => asUser(P2, () => db.query(`select status from public.respond_to_donation_request('${pdr?.id}', true)`)))
paccepted?.rows?.[0]?.status === 'ACCEPTED' ? ok('request is paccepted') : fail('request is paccepted', JSON.stringify(paccepted?.rows))
await expectError('an answered request cannot be answered again', () => asUser(P2, () => db.query(`select public.respond_to_donation_request('${pdr?.id}', false)`)), /already been answered/)
const pn1 = await asUser(P1, () => db.query(`select kind from public.notifications where user_id = '${P1}' and kind = 'ACCEPTED'`))
pn1.rows.length === 1 ? ok('requester gets an ACCEPTED alert') : fail('requester gets an ACCEPTED alert', pn1.rows.length)
const pc1 = await asUser(P1, () => db.query(`select * from public.get_donation_contacts('${pdr?.id}')`))
const pcc = pc1.rows[0] || {}
pcc.user_id === P2 && pcc.phone_number && pcc.email && pcc.address === null ? ok("requester sees the donor's phone and email, not the address by default") : fail("requester sees the donor's phone and email, not the address by default", JSON.stringify(pcc))
await asUser(P2, () => db.query(`update public.profiles set share_address = true where id = '${P2}'`))
const pc1b = await asUser(P1, () => db.query(`select address from public.get_donation_contacts('${pdr?.id}')`))
pc1b.rows[0]?.address === '12 Temple Street' ? ok('address is shared once the donor allows it') : fail('address is shared once the donor allows it', JSON.stringify(pc1b.rows))
const pc2 = await asUser(P2, () => db.query(`select user_id from public.get_donation_contacts('${pdr?.id}')`))
pc2.rows[0]?.user_id === P1 ? ok("donor sees the requester's details") : fail("donor sees the requester's details", JSON.stringify(pc2.rows))
await expectError('outsiders cannot read contact details', () => asUser(P3, () => db.query(`select * from public.get_donation_contacts('${pdr?.id}')`)), /not found/)

await expectOk('requester sends a message', () => asUser(P1, () => db.query(`select public.send_donation_message('${pdr?.id}', 'Thank you! I will be at the blood bank at 10.')`)))
await expectOk('donor replies', () => asUser(P2, () => db.query(`select public.send_donation_message('${pdr?.id}', 'See you there')`)))
await db.exec(`update public.donation_requests set needed_by = now() - interval '8 days' where id = '${pdr?.id}'`)
await expectError('contacts close 7 days after the need', () => asUser(P1, () => db.query(`select * from public.get_donation_contacts('${pdr?.id}')`)), /request has ended/)
await expectError('chat closes 7 days after the need', () => asUser(P1, () => db.query(`select public.send_donation_message('${pdr?.id}', 'still there?')`)), /request has ended/)
await db.exec(`update public.donation_requests set needed_by = now() + interval '1 day' where id = '${pdr?.id}'`)
const pthread = await asUser(P2, () => db.query(`select body from public.donation_messages where request_id = '${pdr?.id}' order by created_at`))
pthread.rows.length === 2 ? ok('both people read the conversation') : fail('both people read the conversation', pthread.rows.length)
const poutsiderThread = await asUser(P3, () => db.query(`select body from public.donation_messages`))
poutsiderThread.rows.length === 0 ? ok('outsiders cannot read messages') : fail('outsiders cannot read messages', poutsiderThread.rows.length)
const pmsgAlert = await asUser(P2, () => db.query(`select kind, actor_id from public.notifications where user_id = '${P2}' and kind = 'MESSAGE'`))
pmsgAlert.rows.length === 1 && pmsgAlert.rows[0].actor_id === P1 ? ok('a message alert names the sender') : fail('a message alert names the sender', JSON.stringify(pmsgAlert.rows))
await expectError('empty message rejected', () => asUser(P1, () => db.query(`select public.send_donation_message('${pdr?.id}', '   ')`)), /up to 1000/)
await expectError('browser cannot insert messages directly', () => asUser(P1, () => db.query(`insert into public.donation_messages (request_id, sender_id, body) values ('${pdr?.id}', '${P1}', 'x')`)), /permission denied/)

const pexp = await asUser(P1, () => db.query(`select public.export_my_data() as d`))
pexp.rows[0]?.d?.messages?.length === 2 && pexp.rows[0]?.d?.donation_requests?.length === 1 ? ok('export includes requests and messages') : fail('export includes requests and messages', JSON.stringify(pexp.rows[0]?.d)?.slice(0, 200))

await expectError('cannot report a stranger', () => asUser(P3, () => db.query(`select public.report_user('${P1}', null, 'spam messages')`)), /in contact with/)
await expectOk('participant can report the other person', () => asUser(P1, () => db.query(`select public.report_user('${P2}', '${pdr?.id}', 'asked for money')`)))
const otherReq = await db.query(`select id from public.blood_requests limit 1`)
await expectError('a report cannot name an unrelated request', () => asUser(P1, () => db.query(`select public.report_user('${P2}', '${otherReq.rows[0]?.id || '00000000-0000-4000-8000-0000000000ff'}', 'asked for money')`)), /not between you and this person/)
await expectOk('donor blocks the requester', () => asUser(P2, () => db.query(`select public.set_user_block('${P1}', true)`)))
const pafterBlock = await db.query(`select status from public.donation_requests where id = '${pdr?.id}'`)
pafterBlock.rows[0]?.status === 'CANCELLED' ? ok('blocking closes the open request') : fail('blocking closes the open request', JSON.stringify(pafterBlock.rows))
await expectError('blocked person cannot message', () => asUser(P1, () => db.query(`select public.send_donation_message('${pdr?.id}', 'hello?')`)), /after the donor accepts|cannot message/)
await expectError('a blocked person cannot tell they were blocked', () => send(P1, P2), /This donor is not available right now/)
await expectError('the blocker is told how to undo the block', () => send(P2, P1), /You have blocked this person/)
await expectOk('donor unblocks', () => asUser(P2, () => db.query(`select public.set_user_block('${P1}', false)`)))

// A member can ask many donors at once (migration 16): 30 waiting, 50 a day.
const BULK = Array.from({ length: 30 }, (_, i) => `b0b0b0b0-0000-4000-8000-${String(i + 1).padStart(12, '0')}`)
for (const [i, id] of BULK.entries()) {
  const email = `bulk-${i}@example.test`
  await db.exec(`insert into auth.users (id, email) values ('${id}', '${email}')`)
  await asUser(id, () => db.query(`insert into public.profiles (id, email, full_name, phone_number, date_of_birth, blood_group, city, availability) values ('${id}', '${email}', 'Bulk Donor ${i}', '+91977${id.slice(-7)}', '1994-05-05', 'O+', 'Chennai', 'Available')`))
}
const countOf = async (where) => Number((await db.query(`select count(*)::int as n from public.donation_requests where requester_id = '${P1}' and ${where}`)).rows[0].n)
await expectOk('two donors asked back to back', async () => { await send(P1, DONORS[0]); return send(P1, DONORS[1]) })
await expectError('deletion waits while a person-to-person request is open', () => asUser(DONORS[0], () => db.query(`select public.delete_my_account()`)), /still waiting or accepted/)
const targets = [...DONORS, ...BULK]
let nextTarget = 2
while (await countOf(`status = 'PENDING'`) < 30) await send(P1, targets[nextTarget++])
await countOf(`status = 'PENDING'`) === 30 ? ok('30 requests can wait for an answer at once') : fail('30 requests can wait for an answer at once', await countOf(`status = 'PENDING'`))
await expectError('at most 30 requests waiting at once', () => send(P1, targets[nextTarget]), /waiting for an answer/)
await expectOk('requester cancels a waiting request', () => asUser(P1, () => db.query(`select public.cancel_donation_request((select id from public.donation_requests where requester_id = '${P1}' and donor_id = '${DONORS[0]}' and status = 'PENDING'))`)))
await expectOk('after a cancel, another donor can be asked', () => send(P1, targets[nextTarget]))
await asUser(P1, () => db.query(`select public.cancel_donation_request(id) from public.donation_requests where requester_id = '${P1}' and status = 'PENDING'`))
let dayCount = 0
while (await countOf(`created_at > now() - interval '24 hours'`) < 50) await send(P1, targets[dayCount++])
await expectError('at most 50 requests a day', () => send(P1, targets[dayCount]), /Too many requests today/)

await db.exec(`insert into auth.users (id, email) values ('${'a1a1a1a1-0000-4000-8000-000000000009'}', 'nine@p2p.test')`)
await db.exec(`insert into auth.mfa_factors (user_id, status) values ('${P3}', 'verified')`)
await expectError('password-only session of a two-step account cannot send', () => send(P3, DONORS[3]), /two-step verification code/)

// The directory shows first name and last-name initial, never contact details
const names = await db.query(`select public.directory_display_name('Kumar Selvam', gen_random_uuid()) as two, public.directory_display_name('  Meena ', gen_random_uuid()) as one,
  public.directory_display_name('Priya Devi Raman', gen_random_uuid()) as three, public.directory_display_name(null, '12345678-0000-4000-8000-000000000000') as none`)
const nm = names.rows[0]
nm.two === 'Kumar Selvam' && nm.one === 'Meena' && nm.three === 'Priya Devi Raman' && nm.none === 'Donor 12345678' ? ok('directory label is the full name') : fail('directory label is the full name', JSON.stringify(nm))
const listed = await asUser(P1, () => db.query(`select display_name from public.donor_directory where user_id = '${P2}'`))
listed.rows[0]?.display_name === 'Kumar Selvam' ? ok('members see the donor by name in the directory') : fail('members see the donor by name in the directory', JSON.stringify(listed.rows))
await asUser(P2, () => db.query(`update public.profiles set full_name = 'Kumaran Selvam' where id = '${P2}'`))
const renamed = await asUser(P1, () => db.query(`select display_name from public.donor_directory where user_id = '${P2}'`))
renamed.rows[0]?.display_name === 'Kumaran Selvam' ? ok('editing the name refreshes the directory') : fail('editing the name refreshes the directory', JSON.stringify(renamed.rows))
// Odd spacing never breaks the label: tabs and Unicode spaces become one space
const oddNames = { tab: 'Kumar\tSelvam', nbsp: 'Kumar\u00a0Selvam', wide: 'Kumar\u3000Selvam', trailing: 'Kumar Selvam\t', newline: 'Priya\nDevi Raman', blank: ' \t\u00a0 ' }
const oddWant = { tab: 'Kumar Selvam', nbsp: 'Kumar Selvam', wide: 'Kumar Selvam', trailing: 'Kumar Selvam', newline: 'Priya Devi Raman', blank: 'Donor 12345678' }
for (const [k, v] of Object.entries(oddNames)) {
  const r = await db.query(`select public.directory_display_name($1, '12345678-0000-4000-8000-000000000000') as n`, [v])
  r.rows[0]?.n === oddWant[k] ? ok(`directory label is clean with odd spacing (${k})`) : fail(`directory label is clean with odd spacing (${k})`, JSON.stringify(r.rows[0]))
}
const longName = await db.query(`select public.directory_display_name(repeat('A', 100), gen_random_uuid()) as n`)
longName.rows[0]?.n?.length === 60 ? ok('a very long name is cut to 60 characters') : fail('a very long name is cut to 60 characters', JSON.stringify(longName.rows))
await expectError('browsers cannot call the naming helper directly', () => asAnon(() => db.query(`select public.directory_display_name('x y', gen_random_uuid())`)), /permission denied/)

// A profile must be complete (blood group, phone, date of birth, city) before
// its owner can browse donors or use person-to-person requests.
const G1 = 'a1a1a1a1-0000-4000-8000-0000000000aa'
await db.exec(`insert into auth.users (id, email) values ('${G1}', 'google-new@example.test')`)
await asUser(G1, () => db.query(`insert into public.profiles (id, email, full_name) values ('${G1}', 'google-new@example.test', 'New Google User')`))
const gDir = await asUser(G1, () => db.query(`select count(*)::int as n from public.donor_directory`))
gDir.rows[0]?.n === 0 ? ok('an incomplete profile cannot browse the donor directory') : fail('an incomplete profile cannot browse the donor directory', JSON.stringify(gDir.rows))
await expectError('an incomplete profile cannot send a request', () => send(G1, P2), /Complete your profile first/)
const gComplete = await asUser(G1, () => db.query(`select public.profile_is_complete() as done`))
gComplete.rows[0]?.done === false ? ok('profile_is_complete() is false for a new Google account') : fail('profile_is_complete() is false for a new Google account', JSON.stringify(gComplete.rows))
await asUser(G1, () => db.query(`update public.profiles set phone_number = '+919800000099', date_of_birth = '1996-06-06', blood_group = 'AB+', city = 'Madurai' where id = '${G1}'`))
const gDir2 = await asUser(G1, () => db.query(`select count(*)::int as n from public.donor_directory`))
gDir2.rows[0]?.n > 0 ? ok('after completing the profile the directory opens') : fail('after completing the profile the directory opens', JSON.stringify(gDir2.rows))
await expectError('browsers cannot call profile_is_complete as anon', () => asAnon(() => db.query(`select public.profile_is_complete()`)), /permission denied/)

// Shared limits for the server functions: AI questions per day, one SMS alert per hour.
const R1 = 'b1b1b1b1-0000-4000-8000-000000000001'
const R2 = 'b1b1b1b1-0000-4000-8000-000000000002'
const E1 = 'b1b1b1b1-0000-4000-8000-0000000000e1'
const E2 = 'b1b1b1b1-0000-4000-8000-0000000000e2'
const N1 = 'b1b1b1b1-0000-4000-8000-0000000000f1'
for (const [id, name, availability] of [[R1, 'Ravi Kumar', 'Unavailable'], [R2, 'Lakshmi Devi', 'Unavailable'], [E1, 'Arun Prakash', 'Available'], [E2, 'Divya Mohan', 'Available']]) {
  const email = `limits-${id}@example.test`
  await db.exec(`insert into auth.users (id, email) values ('${id}', '${email}')`)
  await asUser(id, () => db.query(`insert into public.profiles (id, email, full_name, phone_number, date_of_birth, blood_group, city, availability) values ('${id}', '${email}', '${name}', '+9197000${id.slice(-5)}', '1988-08-08', 'O+', 'Chennai', '${availability}')`))
}
await db.exec(`insert into auth.users (id, email) values ('${N1}', 'no-profile@example.test')`)

const quota = (uid, limit, claims) => asUser(uid, () => db.query(`select public.consume_ai_quota(${limit}) as ok`), claims).then((r) => r.rows[0]?.ok)
const quotaRun = []
for (let i = 0; i < 4; i++) quotaRun.push(await quota(R1, 3))
JSON.stringify(quotaRun) === '[true,true,true,false]' ? ok('AI quota counts up to the limit, then refuses') : fail('AI quota counts up to the limit, then refuses', JSON.stringify(quotaRun))
const r1Count = await db.query(`select count from public.ai_usage where user_id = '${R1}' and day = (now() at time zone 'Asia/Kolkata')::date`)
r1Count.rows[0]?.count === 3 ? ok('a refused question is not counted') : fail('a refused question is not counted', JSON.stringify(r1Count.rows))
await quota(R2, 3) === true ? ok("another member's AI quota is separate") : fail("another member's AI quota is separate", 'refused')
const noProfile = [await quota(N1, 0), await quota(N1, 0)]
JSON.stringify(noProfile) === '[true,false]' ? ok('AI quota works without a complete profile and clamps the limit to at least 1') : fail('AI quota works without a complete profile and clamps the limit to at least 1', JSON.stringify(noProfile))
const big = []
for (let i = 0; i < 201; i++) big.push(await quota(R2, 100000))
big.filter(Boolean).length === 199 && big.at(-1) === false ? ok('AI quota limit is capped at 200 a day') : fail('AI quota limit is capped at 200 a day', `${big.filter(Boolean).length} counted`)
await db.exec(`insert into public.ai_usage (user_id, day, count) values ('${R1}', (now() at time zone 'Asia/Kolkata')::date - 30, 5)`)
await quota(R1, 10)
const oldRows = await db.query(`select count(*)::int as n from public.ai_usage where user_id = '${R1}' and day < (now() at time zone 'Asia/Kolkata')::date - 7`)
oldRows.rows[0].n === 0 ? ok('old AI counters are cleaned up') : fail('old AI counters are cleaned up', oldRows.rows[0].n)
await expectError('anonymous cannot use the AI quota', () => asAnon(() => db.query(`select public.consume_ai_quota(60)`)), /permission denied/)
await expectError('browser cannot read AI usage', () => asUser(R1, () => db.query(`select * from public.ai_usage`)), /permission denied/)
await expectError('browser cannot write AI usage', () => asUser(R1, () => db.query(`insert into public.ai_usage (user_id, day, count) values ('${R1}', current_date + 1, 0)`)), /permission denied/)
await expectError('password-only session of a two-step account cannot use the AI quota', () => quota(P3, 60), /two-step verification code/)
await quota(P3, 60, { aal: 'aal2' }) === true ? ok('the same account can use the AI quota after the code') : fail('the same account can use the AI quota after the code', 'refused')

const claim = (uid, id, claims) => asUser(uid, () => db.query(`select public.claim_emergency_alert('${id}') as ok`), claims).then((r) => r.rows[0]?.ok)
const reqA = (await send(R1, E1)).rows[0]
await claim(R2, reqA.id) === false ? ok("cannot claim an alert for someone else's request") : fail("cannot claim an alert for someone else's request", 'claimed')
await claim(R1, reqA.id) === true ? ok('requester claims one alert for a fresh waiting request') : fail('requester claims one alert for a fresh waiting request', 'refused')
const stampedA = await db.query(`select alerted_at is not null as stamped from public.donation_requests where id = '${reqA.id}'`)
stampedA.rows[0]?.stamped ? ok('claimed request records alerted_at') : fail('claimed request records alerted_at', JSON.stringify(stampedA.rows))
await claim(R1, reqA.id) === false ? ok('the same request cannot be alerted twice') : fail('the same request cannot be alerted twice', 'claimed again')
const reqB = (await send(R1, E2)).rows[0]
await claim(R1, reqB.id) === false ? ok('a second request within the hour gets no alert') : fail('a second request within the hour gets no alert', 'claimed')
const reqC = (await send(R2, E1)).rows[0]
await db.exec(`update public.donation_requests set created_at = now() - interval '20 minutes' where id = '${reqC.id}'`)
await claim(R2, reqC.id) === false ? ok('a request older than 15 minutes gets no alert') : fail('a request older than 15 minutes gets no alert', 'claimed')
await db.exec(`update public.donation_requests set created_at = now() where id = '${reqC.id}'`)
await claim(R2, reqC.id) === true ? ok('a fresh request of another member still gets its alert') : fail('a fresh request of another member still gets its alert', 'refused')
await claim(R1, '00000000-0000-4000-8000-0000000000ff') === false ? ok('an unknown request gets no alert') : fail('an unknown request gets no alert', 'claimed')
await db.exec(`update public.donation_requests set alerted_at = now() - interval '61 minutes' where id = '${reqA.id}'`)
await asUser(E2, () => db.query(`select public.respond_to_donation_request('${reqB.id}', false)`))
await claim(R1, reqB.id) === false ? ok('an answered request gets no alert') : fail('an answered request gets no alert', 'claimed')
await expectError('anonymous cannot claim an alert', () => asAnon(() => db.query(`select public.claim_emergency_alert('${reqA.id}')`)), /permission denied/)
await expectError('an incomplete profile cannot claim an alert', () => claim(N1, reqA.id), /Complete your profile first/)
await expectError('password-only session of a two-step account cannot claim an alert', () => claim(P3, reqA.id), /two-step verification code/)
await expectError('browser cannot set alerted_at directly', () => asUser(R1, () => db.query(`update public.donation_requests set alerted_at = null where id = '${reqA.id}'`)), /permission denied/)

// Adults only: the database checks the date of birth, not just the form.
const istYearsAgo = (spec) => `to_char((now() at time zone 'Asia/Kolkata')::date - interval '${spec}', 'YYYY-MM-DD')`
const setDob = (uid, expr) => asUser(uid, () => db.query(`update public.profiles set date_of_birth = ${expr} where id = '${uid}' returning date_of_birth`))
await expectError('a 17-year-old is refused', () => setDob(R1, istYearsAgo('17 years')), /at least 18 years old/)
await expectError('a day short of 18 is refused', () => setDob(R1, `to_char((now() at time zone 'Asia/Kolkata')::date - interval '18 years' + interval '1 day', 'YYYY-MM-DD')`), /at least 18 years old/)
await expectOk('turning 18 today is accepted', () => setDob(R1, istYearsAgo('18 years')))
await expectError('an impossible date is refused', () => setDob(R1, `'1990-02-30'`), /valid date of birth/)
await expectError('a date in another format is refused', () => setDob(R1, `'05/05/1990'`), /valid date of birth/)
await expectError('a date in the future is refused', () => setDob(R1, istYearsAgo('-1 year')), /valid date of birth/)
await expectError('an age over 100 is refused', () => setDob(R1, istYearsAgo('101 years')), /valid date of birth/)
await expectOk('an adult date of birth is accepted', () => setDob(R1, `'1985-07-07'`))
await expectOk('an empty date of birth is allowed', () => setDob(R2, `''`))
await expectOk('a missing date of birth is allowed', () => setDob(R2, 'null'))
const M1 = 'b1b1b1b1-0000-4000-8000-0000000000f2'
await db.exec(`insert into auth.users (id, email) values ('${M1}', 'minor@example.test')`)
await expectError('a minor cannot create a profile', () => asUser(M1, () => db.query(`insert into public.profiles (id, email, full_name, date_of_birth) values ('${M1}', 'minor@example.test', 'Minor', ${istYearsAgo('15 years')})`)), /at least 18 years old/)
await db.exec(`set session_replication_role = replica; update public.profiles set date_of_birth = '05/05/1990' where id = '${R2}'; set session_replication_role = origin;`)
await expectOk('saving an unchanged older date of birth is allowed', () => asUser(R2, () => db.query(`update public.profiles set date_of_birth = '05/05/1990', city = 'Erode' where id = '${R2}'`)))
await expectError('changing it still needs a valid date', () => setDob(R2, `'06/05/1990'`), /valid date of birth/)

// Phone numbers and addresses are stored encrypted (migration 15)
const P2_PHONE = `+9198765${P2.slice(-5)}`
const raw = await db.query(`select phone_number, address_line1, phone_enc, address_enc,
  position(convert_to('${P2_PHONE}', 'UTF8') in phone_enc) as phone_at, position(convert_to('Temple', 'UTF8') in address_enc) as address_at
  from public.profiles where id = '${P2}'`)
const r0 = raw.rows[0] || {}
r0.phone_number === null && r0.address_line1 === null ? ok('plain phone and address columns stay empty') : fail('plain phone and address columns stay empty', JSON.stringify({ p: r0.phone_number, a: r0.address_line1 }))
r0.phone_enc && r0.address_enc && r0.phone_at === 0 && r0.address_at === 0 ? ok('stored values are ciphertext, not the plain text') : fail('stored values are ciphertext, not the plain text', JSON.stringify({ p: r0.phone_at, a: r0.address_at }))
await expectError('the browser cannot read the phone column', () => asUser(P2, () => db.query(`select phone_number from public.profiles where id = '${P2}'`)), /permission denied/)
await expectError('the browser cannot read the ciphertext', () => asUser(P2, () => db.query(`select phone_enc from public.profiles where id = '${P2}'`)), /permission denied/)
// Copying someone else's ciphertext into your own row would make get_my_contact_details() decrypt it.
await expectError('the browser cannot write the ciphertext', () => asUser(P1, () => db.query(`update public.profiles set phone_enc = decode('00', 'hex') where id = '${P1}'`)), /permission denied/)
await expectError('the browser cannot insert ciphertext', () => asUser(P3, () => db.query(`insert into public.profiles (id, email, address_enc) values ('${P3}', 'x@example.test', decode('00', 'hex'))`)), /permission denied/)
const encGrants = await db.query(`select count(*)::int as n from information_schema.column_privileges where table_schema = 'public' and table_name = 'profiles' and column_name in ('phone_enc', 'address_enc') and grantee in ('anon', 'authenticated', 'PUBLIC')`)
encGrants.rows[0]?.n === 0 ? ok('no browser role holds any privilege on the ciphertext') : fail('no browser role holds any privilege on the ciphertext', JSON.stringify(encGrants.rows))
const mine = await asUser(P2, () => db.query(`select * from public.get_my_contact_details()`))
mine.rows[0]?.phone_number === P2_PHONE && mine.rows[0]?.address_line1 === '12 Temple Street' ? ok('owner reads their own phone and address') : fail('owner reads their own phone and address', JSON.stringify(mine.rows))
await asUser(P2, () => db.query(`update public.profiles set city = 'Erode', address_line1 = null where id = '${P2}'`))
const mine2 = await asUser(P2, () => db.query(`select * from public.get_my_contact_details()`))
mine2.rows[0]?.phone_number === P2_PHONE && mine2.rows[0]?.address_line1 === null ? ok('clearing the address keeps the phone') : fail('clearing the address keeps the phone', JSON.stringify(mine2.rows))
await asUser(P2, () => db.query(`update public.profiles set address_line1 = '  9 Lake Road ' where id = '${P2}'`))
const mine3 = await asUser(P2, () => db.query(`select * from public.get_my_contact_details()`))
mine3.rows[0]?.address_line1 === '9 Lake Road' && mine3.rows[0]?.phone_number === P2_PHONE ? ok('a new address is encrypted and trimmed') : fail('a new address is encrypted and trimmed', JSON.stringify(mine3.rows))
// The Profile page relies on this: a save that leaves address_line1 out (the
// person did not change it) must keep the stored address and phone.
await asUser(P2, () => db.query(`update public.profiles set city = 'Chennai', additional_info = 'Weekends' where id = '${P2}'`))
const mine4 = await asUser(P2, () => db.query(`select * from public.get_my_contact_details()`))
mine4.rows[0]?.address_line1 === '9 Lake Road' && mine4.rows[0]?.phone_number === P2_PHONE ? ok('an update without the address keeps it') : fail('an update without the address keeps it', JSON.stringify(mine4.rows))
await expectError('an over-long phone is refused', () => asUser(P2, () => db.query(`update public.profiles set phone_number = '+91980000000000000000123' where id = '${P2}'`)), /valid phone number/)
await expectError('anonymous cannot read contact details', () => asAnon(() => db.query(`select * from public.get_my_contact_details()`)), /permission denied/)
await expectError('members cannot decrypt directly', () => asUser(P2, () => db.query(`select public.contact_decrypt(null)`)), /permission denied/)
await expectError('members cannot read the key', () => asUser(P2, () => db.query(`select public.contact_key()`)), /permission denied/)
const pexp2 = await asUser(P2, () => db.query(`select public.export_my_data() as d`))
const pprof = pexp2.rows[0]?.d?.profile || {}
pprof.phone_number === P2_PHONE && pprof.address_line1 === '9 Lake Road' && !('phone_enc' in pprof) && !('address_enc' in pprof)
  ? ok('export decrypts the owner\'s phone and address, without ciphertext') : fail('export decrypts the owner\'s phone and address, without ciphertext', JSON.stringify(pprof))
const ENC1 = 'b1b1b1b1-0000-4000-8000-0000000000f3'
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${ENC1}', 'meta@example.test', '{"full_name":"Meta","phone_number":"+919811111111"}')`)
await asUser(ENC1, () => db.query(`insert into public.profiles (id, email, full_name, phone_number) values ('${ENC1}', 'meta@example.test', 'Meta', '+919811111111')`))
const meta = await db.query(`select raw_user_meta_data as m from auth.users where id = '${ENC1}'`)
!('phone_number' in (meta.rows[0]?.m || {})) && meta.rows[0]?.m?.full_name === 'Meta' ? ok('sign-up metadata loses its plain phone copy') : fail('sign-up metadata loses its plain phone copy', JSON.stringify(meta.rows))
const e1done = await asUser(ENC1, () => db.query(`select * from public.get_my_contact_details()`))
e1done.rows[0]?.phone_number === '+919811111111' ? ok('a new profile\'s phone is encrypted on insert') : fail('a new profile\'s phone is encrypted on insert', JSON.stringify(e1done.rows))
await db.exec(`insert into auth.mfa_factors (user_id, status) values ('${ENC1}', 'verified')`)
await expectError('password-only session cannot read own contact details', () => asUser(ENC1, () => db.query(`select * from public.get_my_contact_details()`)), /two-step verification code/)
await expectOk('the same account reads them after the code', () => asUser(ENC1, () => db.query(`select * from public.get_my_contact_details()`), { aal: 'aal2' }))
await db.exec(`begin; delete from vault.secrets where name = 'bconnect_contact_key';`)
try {
  await expectError('without the key nothing is decrypted', () => db.query(`select public.contact_decrypt(phone_enc) from public.profiles where id = '${P2}'`), /encryption key is missing/)
} finally { await db.exec('rollback;') }

console.log(failures ? `\n${failures} FAILED` : '\nALL DATABASE CHECKS PASSED')
process.exit(failures ? 1 : 0)
