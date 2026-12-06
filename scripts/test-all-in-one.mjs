// Proves supabase/supabase_all_in_one.sql builds exactly the database that the
// files in supabase/migrations/ build, and that it is safe to re-run.
//
//   A = empty Postgres + every migration in order
//   B = empty Postgres + supabase_all_in_one.sql
//
// Checks: A and B have identical tables, columns, defaults, constraints,
// indexes, RLS flags, policies, table and column grants, functions (body,
// security, settings, privileges), triggers and Realtime publication;
// running the file again on B, or on top of A (like the live project), changes
// nothing; and the file's own summary query reports the expected counts.
// Run with `npm run test:all-in-one`.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFile(path.join(root, p), 'utf8')

let failures = 0
const ok = (name) => console.log(`PASS ${name}`)
const fail = (name, detail) => { failures++; console.log(`FAIL ${name}\n${detail}`) }

// Minimal Supabase environment: roles, auth schema and the Realtime publication.
async function freshDatabase() {
  const db = new PGlite({ extensions: { pgcrypto } })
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
  `)
  return db
}

const SNAPSHOT_QUERIES = {
  columns: `select table_name, ordinal_position, column_name, data_type, is_nullable, coalesce(column_default, '') as column_default
    from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position`,
  // NOT VALID only says whether rows that existed before the constraint were
  // checked; a fresh install validates everything, so it is ignored here.
  constraints: `select conrelid::regclass::text as tbl, conname, contype, replace(pg_get_constraintdef(oid), ' NOT VALID', '') as def
    from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2`,
  indexes: `select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2`,
  rls: `select relname, relrowsecurity, relforcerowsecurity from pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`,
  policies: `select tablename, policyname, permissive, roles::text, cmd, coalesce(qual, '') as qual, coalesce(with_check, '') as with_check
    from pg_policies where schemaname = 'public' order by 1, 2`,
  tableGrants: `select table_name, grantee, privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC') order by 1, 2, 3`,
  columnGrants: `select table_name, column_name, grantee, privilege_type from information_schema.column_privileges
    where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC') order by 1, 2, 3, 4`,
  functions: `select proname, pg_get_function_identity_arguments(oid) as args, pg_get_function_result(oid) as result,
      prosecdef, provolatile, coalesce(array_to_string(proconfig, ','), '') as config,
      regexp_replace(prosrc, '\\s+', ' ', 'g') as body, coalesce(proacl::text, '') as acl
    from pg_proc where pronamespace = 'public'::regnamespace order by 1, 2`,
  triggers: `select tgrelid::regclass::text as tbl, tgname, pg_get_triggerdef(oid) as def, tgenabled
    from pg_trigger where not tgisinternal order by 1, 2`,
  publication: `select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1, 2`,
}

async function snapshot(db) {
  const out = {}
  for (const [key, sql] of Object.entries(SNAPSHOT_QUERIES)) out[key] = (await db.query(sql)).rows
  return out
}

function compare(label, a, b) {
  let same = true
  for (const key of Object.keys(SNAPSHOT_QUERIES)) {
    const left = a[key].map((row) => JSON.stringify(row))
    const right = b[key].map((row) => JSON.stringify(row))
    const onlyA = left.filter((row) => !right.includes(row))
    const onlyB = right.filter((row) => !left.includes(row))
    if (onlyA.length || onlyB.length) {
      same = false
      fail(`${label}: ${key}`, [...onlyA.map((r) => `  only in first:  ${r}`), ...onlyB.map((r) => `  only in second: ${r}`)].join('\n'))
    }
  }
  if (same) ok(`${label} (${Object.keys(SNAPSHOT_QUERIES).length} catalog areas identical)`)
  return same
}

const allInOne = await read(process.env.ALL_IN_ONE_FILE || 'supabase/supabase_all_in_one.sql')

// A: the migration history
const migrationFiles = (await readdir(path.join(root, 'supabase/migrations'))).filter((f) => f.endsWith('.sql')).sort()
const a = await freshDatabase()
for (const file of migrationFiles) await a.exec(await read(`supabase/migrations/${file}`))
ok(`applied ${migrationFiles.length} migrations to database A`)
const snapA = await snapshot(a)

// B: the single file
const b = await freshDatabase()
let summary
try {
  const results = await b.exec(allInOne)
  summary = results.at(-1)?.rows?.[0]
  ok('supabase_all_in_one.sql runs on an empty database')
} catch (error) {
  fail('supabase_all_in_one.sql runs on an empty database', error.message)
  process.exit(1)
}
const snapB = await snapshot(b)
compare('single file builds the same database as the migrations', snapA, snapB)

// The file's own summary
const expected = { tables: 18, rls_enabled: 18, policies: 40, functions: 36, triggers: 11, realtime_notifications: true, anon_table_grants: 0, unexpected_policies: 'none' }
const got = Object.fromEntries(Object.entries(summary || {}).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v]))
const mismatched = Object.entries(expected).filter(([k, v]) => got[k] !== v)
mismatched.length ? fail('summary query reports the expected counts', JSON.stringify(got)) : ok(`summary query: ${JSON.stringify(got)}`)

// Re-running is a no-op
await b.exec(allInOne)
compare('running the file a second time changes nothing', snapB, await snapshot(b))

// Running it on a database built by the migrations (like the live project) is a no-op
await a.exec(allInOne)
compare('running the file on a migrated database changes nothing', snapA, await snapshot(a))

// The script must never drop, truncate or delete anything when it runs.
const statements = allInOne
  .replace(/\$\$[\s\S]*?\$\$/g, '')        // function bodies run later, not now
  .replace(/\$f\$[\s\S]*?\$f\$/g, '')
  .replace(/--.*$/gm, '')
const destructive = statements
  .split(';')
  .map((s) => s.trim().replace(/\s+/g, ' '))
  // A statement that starts with DROP/TRUNCATE/DELETE, or an ALTER that drops
  // something. "on delete cascade" in a foreign key is not a statement.
  .filter((s) => /^(drop|truncate|delete)\b/i.test(s) || /^alter\b.*\bdrop\b/i.test(s))
destructive.length ? fail('no DROP, TRUNCATE or DELETE statements', destructive.join('\n')) : ok('no DROP, TRUNCATE or DELETE statements')

console.log(failures ? `\n${failures} FAILED` : '\nALL-IN-ONE CHECKS PASSED')
process.exit(failures ? 1 : 0)
