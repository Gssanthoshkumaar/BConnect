-- Phone numbers and addresses encrypted in the database (2026-12-07).
--
--   * The key is 32 random bytes made inside the database and kept in
--     Supabase Vault (secret 'bconnect_contact_key'). It is never in the repo,
--     the browser or Vercel. Losing it loses every phone number and address:
--     the owner keeps an offline copy (docs/OPERATIONS.md).
--   * profiles.phone_enc / profiles.address_enc hold AES-256 (pgcrypto PGP)
--     ciphertext. Triggers encrypt whatever the browser writes to
--     phone_number / address_line1 and leave those columns empty, so a dump,
--     backup, log or mistaken grant shows no plain number or address.
--     (People with SQL-editor or service-role access can still decrypt: this
--     protects data at rest, not against the project owner.)
--   * Only database functions decrypt: get_my_contact_details() for the owner,
--     get_donation_contacts() for an accepted request, export_my_data().
--   * Sign-up metadata in auth.users no longer keeps a plain phone number.
-- Safe to re-run.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- The key: created once, inside the database.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'bconnect_contact_key') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'bconnect_contact_key',
      'B Connect: encrypts phone numbers and addresses. Keep an offline copy; losing it loses them.');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers. Called only from SECURITY DEFINER code; nobody else may run them.
-- ---------------------------------------------------------------------------

create or replace function public.contact_key()
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  k text;
begin
  select s.decrypted_secret into k from vault.decrypted_secrets s where s.name = 'bconnect_contact_key';
  if k is null or char_length(k) < 32 then
    raise exception 'Contact encryption key is missing' using errcode = '55000';
  end if;
  return k;
end;
$$;

create or replace function public.contact_encrypt(p_value text)
returns bytea
language sql
stable
set search_path = public, pg_temp
as $$
  select case when nullif(btrim(p_value), '') is null then null
    else extensions.pgp_sym_encrypt(btrim(p_value), public.contact_key(), 'cipher-algo=aes256') end;
$$;

create or replace function public.contact_decrypt(p_value bytea)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case when p_value is null then null
    else extensions.pgp_sym_decrypt(p_value, public.contact_key()) end;
$$;

revoke all on function public.contact_key() from public, anon, authenticated;
revoke all on function public.contact_encrypt(text) from public, anon, authenticated;
revoke all on function public.contact_decrypt(bytea) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Encrypted columns and the triggers that fill them
-- ---------------------------------------------------------------------------

alter table public.profiles add column if not exists phone_enc bytea;
alter table public.profiles add column if not exists address_enc bytea;

-- One trigger per column: an UPDATE that sets only the address must not be
-- read as "clear the phone". Writing null or '' clears the value.
create or replace function public.encrypt_profile_contact()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_argv[0] = 'phone' then
    if char_length(btrim(coalesce(new.phone_number, ''))) > 20 then
      raise exception 'Enter a valid phone number with country code, for example +919876543210.' using errcode = '22023';
    end if;
    new.phone_enc := public.contact_encrypt(new.phone_number);
    new.phone_number := null;
    -- The sign-up form passes the phone in auth metadata; remove that plain copy.
    update auth.users set raw_user_meta_data = raw_user_meta_data - 'phone_number'
      where id = new.id and raw_user_meta_data ? 'phone_number';
  elsif tg_argv[0] = 'address' then
    if char_length(btrim(coalesce(new.address_line1, ''))) > 200 then
      raise exception 'Keep the address under 200 characters.' using errcode = '22023';
    end if;
    new.address_enc := public.contact_encrypt(new.address_line1);
    new.address_line1 := null;
  end if;
  return new;
end;
$$;

revoke all on function public.encrypt_profile_contact() from public, anon, authenticated;

create or replace trigger profiles_encrypt_phone
before insert or update of phone_number on public.profiles
for each row execute function public.encrypt_profile_contact('phone');

create or replace trigger profiles_encrypt_address
before insert or update of address_line1 on public.profiles
for each row execute function public.encrypt_profile_contact('address');

-- Existing rows: re-writing the plain value fires the triggers above.
update public.profiles set phone_number = phone_number where phone_number is not null;
update public.profiles set address_line1 = address_line1 where address_line1 is not null;
update auth.users set raw_user_meta_data = raw_user_meta_data - 'phone_number'
  where raw_user_meta_data ? 'phone_number';

-- The plain columns are always empty now; the browser may still write them
-- (the triggers encrypt) but reads its own values through the function below.
revoke select (phone_number, address_line1) on public.profiles from authenticated;
-- The ciphertext is never readable or writable from outside: otherwise a member
-- could copy someone else's ciphertext into their own row and have
-- get_my_contact_details() decrypt it. (profiles has no table-wide grants; this
-- states it for these columns and the tests check it.)
revoke select (phone_enc, address_enc), insert (phone_enc, address_enc), update (phone_enc, address_enc)
  on public.profiles from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reading: the owner, an accepted request's partner, the data export
-- ---------------------------------------------------------------------------

create or replace function public.get_my_contact_details()
returns table (phone_number text, address_line1 text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.session_meets_mfa() then
    raise exception 'Enter your two-step verification code first' using errcode = '42501';
  end if;
  return query
    select public.contact_decrypt(p.phone_enc), public.contact_decrypt(p.address_enc)
    from public.profiles p where p.id = uid;
end;
$$;

revoke all on function public.get_my_contact_details() from public, anon;
grant execute on function public.get_my_contact_details() to authenticated;

-- A profile is complete once it has what every donor gives at sign-up.
create or replace function public.profile_is_complete()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and public.is_valid_blood_group(p.blood_group)
      and p.phone_enc is not null
      and nullif(btrim(coalesce(p.date_of_birth, '')), '') is not null
      and nullif(btrim(coalesce(p.city, '')), '') is not null
  );
$$;

revoke all on function public.profile_is_complete() from public, anon;
grant execute on function public.profile_is_complete() to authenticated;

-- The other person's contact details, for an accepted request only.
create or replace function public.get_donation_contacts(p_request_id uuid)
returns table (user_id uuid, full_name text, phone_number text, email text, city text, address text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := public.p2p_caller();
  target public.donation_requests;
  other uuid;
begin
  select * into target from public.donation_requests where id = p_request_id;
  if not found or caller not in (target.requester_id, target.donor_id) then
    raise exception 'Request not found' using errcode = '22023';
  end if;
  if target.status <> 'ACCEPTED' then
    raise exception 'Contact details are shared only after the donor accepts' using errcode = '22023';
  end if;
  -- Contact details and chat are for arranging one donation, not forever:
  -- they close 7 days after the time the blood was needed.
  if coalesce(target.needed_by, target.responded_at, target.created_at) + interval '7 days' < now() then
    raise exception 'This request has ended, so contact details and chat are closed' using errcode = '22023';
  end if;
  other := case when caller = target.requester_id then target.donor_id else target.requester_id end;
  if public.p2p_is_blocked(caller, other) then
    raise exception 'Contact details are not available' using errcode = '22023';
  end if;
  return query
    select p.id, p.full_name, public.contact_decrypt(p.phone_enc),
      case when p.email like '%@no-email.invalid' then null else p.email end,
      p.city,
      case when p.share_address then public.contact_decrypt(p.address_enc) else null end
    from public.profiles p where p.id = other;
end;
$$;

revoke all on function public.get_donation_contacts(uuid) from public, anon;
grant execute on function public.get_donation_contacts(uuid) to authenticated;

-- Everything the database holds about the signed-in user, as one JSON
-- document (DPDP Act 2023). Only the user's own phone from contact releases.
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in to download your data' using errcode = '42501';
  end if;
  if not public.session_meets_mfa() then
    raise exception 'Enter your two-step verification code first' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'exported_at', now(),
    'format', 'b-connect-export-v2',
    -- Phone and address are stored encrypted: decrypt them for the owner.
    'profile', (select (to_jsonb(p) - 'is_admin' - 'phone_enc' - 'address_enc')
      || jsonb_build_object('phone_number', public.contact_decrypt(p.phone_enc),
                            'address_line1', public.contact_decrypt(p.address_enc))
      from public.profiles p where p.id = uid),
    'blood_requests', coalesce((
      select jsonb_agg(to_jsonb(r) - 'idempotency_key' order by r.created_at)
      from public.blood_requests r where r.requester_id = uid), '[]'::jsonb),
    'request_consents', coalesce((
      select jsonb_agg(jsonb_build_object('consent_version', c.consent_version, 'accepted_at', c.accepted_at) order by c.accepted_at)
      from public.request_consents c where c.requester_id = uid), '[]'::jsonb),
    'notifications', coalesce((
      select jsonb_agg(jsonb_build_object('title', n.title, 'body', n.body, 'kind', n.kind, 'status', n.status, 'created_at', n.created_at) order by n.created_at)
      from public.notifications n where n.user_id = uid), '[]'::jsonb),
    'donation_history', coalesce((
      select jsonb_agg(to_jsonb(d) - 'donor_id' order by d.donation_date)
      from public.donation_history d where d.donor_id = uid), '[]'::jsonb),
    'donation_requests', coalesce((
      select jsonb_agg(jsonb_build_object('role', case when q.requester_id = uid then 'requester' else 'donor' end,
        'blood_group', q.blood_group, 'hospital_name', q.hospital_name, 'city', q.city, 'units', q.units,
        'needed_by', q.needed_by, 'message', q.safe_message, 'status', q.status,
        'created_at', q.created_at, 'responded_at', q.responded_at) order by q.created_at)
      from public.donation_requests q where q.requester_id = uid or q.donor_id = uid), '[]'::jsonb),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('request_created_at', q.created_at,
        'from', case when m.sender_id = uid then 'me' else 'other person' end,
        'body', m.body, 'sent_at', m.created_at) order by m.created_at)
      from public.donation_messages m join public.donation_requests q on q.id = m.request_id
      where q.requester_id = uid or q.donor_id = uid), '[]'::jsonb),
    'blocked_people', (select count(*) from public.user_blocks b where b.blocker_id = uid),
    'reports_made', coalesce((
      select jsonb_agg(jsonb_build_object('reason', a.reason, 'created_at', a.created_at) order by a.created_at)
      from public.abuse_reports a where a.reporter_id = uid), '[]'::jsonb),
    'partner_applications', coalesce((
      select jsonb_agg(jsonb_build_object('legal_name', a.legal_name, 'public_name', a.public_name, 'city', a.city,
        'registration_reference', a.registration_reference, 'review_status', a.review_status, 'submitted_at', a.submitted_at) order by a.submitted_at)
      from public.organization_applications a where a.applicant_id = uid), '[]'::jsonb),
    'coordinator_roles', coalesce((
      select jsonb_agg(jsonb_build_object('organization', o.display_name, 'role', m.role, 'status', m.status, 'granted_at', m.granted_at))
      from public.coordinator_memberships m join public.pilot_organizations o on o.id = m.organization_id
      where m.user_id = uid), '[]'::jsonb),
    'donor_eligibility', coalesce((
      select jsonb_agg(jsonb_build_object('organization', o.display_name, 'status', e.status, 'reviewed_at', e.reviewed_at, 'expires_at', e.expires_at))
      from public.donor_eligibility_reviews e join public.pilot_organizations o on o.id = e.organization_id
      where e.donor_id = uid), '[]'::jsonb),
    -- Only the user's own number: the other party's phone is their data.
    'contact_releases', coalesce((
      select jsonb_agg(jsonb_build_object('blood_request_id', x.blood_request_id,
        'role', case when x.requester_id = uid then 'requester' else 'donor' end,
        'your_phone_shared', case when x.requester_id = uid then x.requester_phone else x.donor_phone end,
        'approved_at', x.approved_at, 'expires_at', x.expires_at))
      from public.contact_releases x where x.requester_id = uid or x.donor_id = uid), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- Let the API see get_my_contact_details() at once, not after its next cache refresh.
notify pgrst, 'reload schema';
