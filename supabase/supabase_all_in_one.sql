-- =============================================================================
-- B Connect — complete database schema in one file
-- =============================================================================
--
-- The final state of all seven files in supabase/migrations/ (2026-08-14 to
-- 2026-11-24), written as one script that can be pasted into the Supabase SQL
-- Editor and run as a whole.
--
-- What it creates
--   14 tables with constraints, foreign keys and indexes; 16 functions;
--   8 triggers; row-level security on every table with 32 policies; column-
--   level grants for the `authenticated` role (nothing for `anon`); Realtime
--   for notifications.
--
-- Safe to run more than once
--   * Nothing is dropped, truncated or deleted. Tables use CREATE ... IF NOT
--     EXISTS, functions and triggers CREATE OR REPLACE, and policies are
--     created or brought up to date with ALTER POLICY.
--   * Everything runs in one transaction: if any statement fails, nothing
--     changes.
--   * On the live B-Connect project (already at this state) it changes
--     nothing; this is checked by scripts/test-all-in-one.mjs and by running it
--     inside a rolled-back transaction on the live project.
--
-- Not included, on purpose
--   * One-off data repairs from the migrations (for example "O++" -> "O+").
--     They only matter for a database that predates the migrations; for such
--     a database apply supabase/migrations/ in order instead.
--   * supabase/legacy-sql/: superseded helpers. Their columns were never kept
--     and their permissive notification policies were deliberately removed.
--
-- Keep in sync: supabase/migrations/ remains the deployment history. After a
-- new migration, update this file too; `npm run check` fails if the two ever
-- produce different databases.
--
-- Note: Supabase may warn that the script is "destructive" because the body of
-- sync_donor_directory_from_profile() contains a DELETE. That statement runs
-- only later, when a donor's blood group becomes invalid; running this script
-- deletes nothing.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Extensions and shared helpers
-- -----------------------------------------------------------------------------

create extension if not exists pgcrypto;

-- The eight real ABO/Rh blood groups. NULL and anything else are not valid.
create or replace function public.is_valid_blood_group(value text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select coalesce(value in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'), false)
$$;

-- -----------------------------------------------------------------------------
-- 2. Tables (in dependency order)
-- -----------------------------------------------------------------------------

-- Private profile of each signed-in user. Readable only by its owner.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text,
  phone_number text,
  blood_group text,
  date_of_birth text,
  last_donation_date text,
  country text default 'India',
  state text,
  city text,
  availability text default 'Unavailable',
  donation_count integer default 0,
  points integer default 0,
  badges jsonb default '[]'::jsonb,
  is_admin boolean default false,
  verified boolean default false,
  avatar_url text,
  address_line1 text,
  additional_info text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint profiles_blood_group_valid
    check (blood_group is null or public.is_valid_blood_group(blood_group)),
  constraint profiles_availability_valid
    check (availability is null or availability in ('Available', 'Unavailable')),
  constraint profiles_text_limits check (
    char_length(coalesce(full_name, '')) <= 120
    and char_length(coalesce(phone_number, '')) <= 20
    and char_length(coalesce(country, '')) <= 80
    and char_length(coalesce(state, '')) <= 80
    and char_length(coalesce(city, '')) <= 80
    and char_length(coalesce(address_line1, '')) <= 200
    and char_length(coalesce(additional_info, '')) <= 1000
  )
);

-- Verified hospital / blood-bank partners. Provisioned server-side only.
create table if not exists public.pilot_organizations (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  display_name text not null,
  city text,
  verification_status text not null default 'PENDING'
    check (verification_status in ('PENDING', 'VERIFIED', 'SUSPENDED', 'REJECTED')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- The requester's consent, written together with each request by the RPC.
create table if not exists public.request_consents (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  consent_version text not null,
  accepted_at timestamptz not null default now(),
  user_agent text,
  created_at timestamptz not null default now()
);

-- Emergency blood requests. Created only through create_pilot_request().
create table if not exists public.blood_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  assigned_donor_id uuid references public.profiles(id) on delete set null,
  patient_name text,
  blood_group text not null,
  units integer not null default 1 check (units between 1 and 10),
  hospital_name text not null,
  hospital_address text,
  city text not null,
  state text,
  country text default 'India',
  emergency_level text not null default 'HIGH'
    check (emergency_level in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  contact_number text,
  additional_notes text,
  status text not null default 'OPEN'
    constraint blood_requests_status_check
    check (status in ('DRAFT', 'REVIEWED', 'MATCHED', 'CONFIRMED', 'FULFILLED', 'CANCELLED', 'OPEN')),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  partner_organization_id uuid references public.pilot_organizations(id) on delete restrict,
  consent_id uuid references public.request_consents(id) on delete restrict,
  reviewed_at timestamptz,
  matched_at timestamptz,
  confirmed_at timestamptz,
  fulfilled_at timestamptz,
  cancelled_at timestamptz,
  escalation_owner text,
  required_by timestamptz,
  idempotency_key uuid,
  constraint blood_requests_field_limits check (
    public.is_valid_blood_group(blood_group)
    and char_length(btrim(hospital_name)) between 2 and 160
    and char_length(btrim(city)) between 2 and 80
    and (patient_name is null or char_length(btrim(patient_name)) between 1 and 80)
    and (additional_notes is null or char_length(additional_notes) <= 500)
    and (hospital_address is null or char_length(hospital_address) <= 200)
  )
);

-- In-app alerts. Written by server workflows; users can only mark them read.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  request_id uuid references public.blood_requests(id) on delete cascade,
  severity text not null default 'HIGH',
  status text not null default 'unread',
  created_at timestamptz default now(),
  constraint notifications_status_valid check (status in ('unread', 'read'))
);

-- Donation records. Written server-side only.
create table if not exists public.donation_history (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.profiles(id) on delete cascade,
  recipient_name text,
  hospital_name text,
  blood_group text,
  units integer not null default 1 check (units between 1 and 10),
  donation_date timestamptz default now(),
  status text not null default 'COMPLETED'
);

-- Pseudonymous donor directory, kept in sync from profiles by a trigger.
-- Never add contact details, dates of birth, email, address or health notes.
-- last_donation_date is kept for compatibility, always NULL and not readable.
create table if not exists public.donor_directory (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null,
  blood_group text not null,
  city text,
  availability text not null default 'Unavailable' check (availability in ('Available', 'Unavailable')),
  verified boolean not null default false,
  donation_count integer not null default 0 check (donation_count >= 0),
  last_donation_date date,
  updated_at timestamptz not null default now(),
  constraint donor_directory_blood_group_valid check (public.is_valid_blood_group(blood_group))
);

-- Earlier direct donor-request model. Kept read-only for existing rows.
create table if not exists public.donation_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  donor_id uuid not null references public.profiles(id) on delete cascade,
  blood_group text not null,
  hospital_name text,
  units integer not null default 1 check (units between 1 and 10),
  safe_message text,
  status text not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> donor_id)
);

-- Applications from hospitals or blood banks to join as partners.
create table if not exists public.organization_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references auth.users(id) on delete cascade,
  legal_name text not null,
  public_name text not null,
  city text not null,
  registration_reference text not null,
  attestation text not null,
  review_status text not null default 'PENDING'
    check (review_status in ('PENDING', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  constraint organization_applications_field_limits check (
    char_length(btrim(legal_name)) between 2 and 160
    and char_length(btrim(public_name)) between 2 and 120
    and char_length(btrim(city)) between 2 and 80
    and char_length(btrim(registration_reference)) between 3 and 80
    and char_length(attestation) <= 400
  )
);

-- Which users coordinate requests for which partner.
create table if not exists public.coordinator_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.pilot_organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('COORDINATOR', 'PARTNER_ADMIN')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED', 'REVOKED')),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- Donor eligibility, recorded by the protected partner operations service.
-- A browser coordinator can never self-certify a donor.
create table if not exists public.donor_eligibility_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.pilot_organizations(id) on delete cascade,
  donor_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('PENDING', 'APPROVED', 'INELIGIBLE', 'EXPIRED')),
  reviewed_by uuid not null references auth.users(id) on delete restrict,
  reviewed_at timestamptz not null default now(),
  expires_at timestamptz,
  note text,
  unique (organization_id, donor_id)
);

-- Phone numbers released to the two parties after an approved match.
create table if not exists public.contact_releases (
  id uuid primary key default gen_random_uuid(),
  blood_request_id uuid not null unique references public.blood_requests(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  donor_id uuid not null references public.profiles(id) on delete cascade,
  requester_phone text,
  donor_phone text,
  release_reason text not null,
  approved_by uuid not null references auth.users(id) on delete restrict,
  approved_at timestamptz not null default now(),
  expires_at timestamptz,
  check (requester_id <> donor_id)
);

-- The partner's approval of a specific donor for a specific request.
create table if not exists public.match_approvals (
  id uuid primary key default gen_random_uuid(),
  blood_request_id uuid not null unique references public.blood_requests(id) on delete cascade,
  donor_id uuid not null references public.profiles(id) on delete restrict,
  eligibility_review_id uuid not null references public.donor_eligibility_reviews(id) on delete restrict,
  status text not null check (status in ('APPROVED', 'REVOKED')),
  approved_by uuid not null references auth.users(id) on delete restrict,
  approved_at timestamptz not null default now(),
  revoked_at timestamptz,
  check ((status = 'APPROVED' and revoked_at is null) or (status = 'REVOKED' and revoked_at is not null))
);

-- Append-only history of every request creation and change.
create table if not exists public.request_audit_log (
  id uuid primary key default gen_random_uuid(),
  blood_request_id uuid not null references public.blood_requests(id) on delete cascade,
  organization_id uuid references public.pilot_organizations(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  from_status text,
  to_status text,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. Indexes
-- -----------------------------------------------------------------------------

-- Lookups and queues
create index if not exists donor_directory_lookup_idx on public.donor_directory (blood_group, city, availability, verified);
create index if not exists blood_requests_participant_idx on public.blood_requests (requester_id, assigned_donor_id, created_at desc);
create index if not exists blood_requests_partner_queue_idx on public.blood_requests (partner_organization_id, status, created_at desc);
create unique index if not exists blood_requests_requester_idempotency_idx on public.blood_requests (requester_id, idempotency_key) where idempotency_key is not null;
create index if not exists donation_requests_participant_idx on public.donation_requests (requester_id, donor_id, created_at desc);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists request_audit_log_request_idx on public.request_audit_log (blood_request_id, occurred_at desc);
create index if not exists coordinator_memberships_active_idx on public.coordinator_memberships (user_id, organization_id) where status = 'ACTIVE';
create index if not exists donor_eligibility_reviews_lookup_idx on public.donor_eligibility_reviews (organization_id, donor_id, status);

-- Every foreign key that is not already covered by an index above
create index if not exists blood_requests_assigned_donor_idx on public.blood_requests (assigned_donor_id);
create index if not exists blood_requests_consent_idx on public.blood_requests (consent_id);
create index if not exists contact_releases_approved_by_idx on public.contact_releases (approved_by);
create index if not exists contact_releases_donor_idx on public.contact_releases (donor_id);
create index if not exists contact_releases_requester_idx on public.contact_releases (requester_id);
create index if not exists coordinator_memberships_granted_by_idx on public.coordinator_memberships (granted_by);
create index if not exists donation_history_donor_idx on public.donation_history (donor_id);
create index if not exists donation_requests_donor_idx on public.donation_requests (donor_id);
create index if not exists donor_eligibility_reviews_donor_idx on public.donor_eligibility_reviews (donor_id);
create index if not exists donor_eligibility_reviews_reviewed_by_idx on public.donor_eligibility_reviews (reviewed_by);
create index if not exists match_approvals_approved_by_idx on public.match_approvals (approved_by);
create index if not exists match_approvals_donor_idx on public.match_approvals (donor_id);
create index if not exists match_approvals_eligibility_review_idx on public.match_approvals (eligibility_review_id);
create index if not exists notifications_request_idx on public.notifications (request_id);
create index if not exists organization_applications_applicant_idx on public.organization_applications (applicant_id, review_status);
create index if not exists organization_applications_reviewed_by_idx on public.organization_applications (reviewed_by);
create index if not exists request_audit_log_actor_idx on public.request_audit_log (actor_id);
create index if not exists request_audit_log_organization_idx on public.request_audit_log (organization_id);
create index if not exists request_consents_requester_idx on public.request_consents (requester_id);

-- -----------------------------------------------------------------------------
-- 4. Functions
-- -----------------------------------------------------------------------------

-- Profiles -> pseudonymous directory. A donor without a confirmed blood group
-- is not discoverable; the full name and donation date are never copied.
create or replace function public.sync_donor_directory_from_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- A donor without a confirmed blood group is not discoverable.
  if not public.is_valid_blood_group(new.blood_group) then
    delete from public.donor_directory where user_id = new.id;
    return new;
  end if;

  insert into public.donor_directory (
    user_id, display_name, blood_group, city, availability, verified,
    donation_count, last_donation_date, updated_at
  )
  values (
    new.id,
    'Donor ' || left(new.id::text, 8),
    new.blood_group,
    nullif(btrim(new.city), ''),
    case when new.availability = 'Available' then 'Available' else 'Unavailable' end,
    coalesce(new.verified, false),
    greatest(coalesce(new.donation_count, 0), 0),
    null,
    now()
  )
  on conflict (user_id) do update set
    blood_group = excluded.blood_group,
    city = excluded.city,
    availability = excluded.availability,
    verified = excluded.verified,
    donation_count = excluded.donation_count,
    last_donation_date = null,
    updated_at = excluded.updated_at;
  return new;
end;
$$;

-- The profile email always comes from the signed-in identity, never the
-- browser. Identities without an email get an address only they can hold.
create or replace function public.bind_profile_email_to_identity()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  identity_email text;
begin
  select users.email into identity_email from auth.users users where users.id = new.id;
  -- Phone-only or anonymous identities have no email: use an address that can
  -- only ever belong to this user rather than trusting the client's value.
  new.email := coalesce(nullif(btrim(identity_email), ''), new.id::text || '@no-email.invalid');
  return new;
end;
$$;

-- A donor who edits their own blood group or date of birth loses the
-- partner-reviewed flag. Corrections by operators keep it.
create or replace function public.reset_verification_on_identity_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) = new.id
     and (new.blood_group is distinct from old.blood_group
          or new.date_of_birth is distinct from old.date_of_birth) then
    new.verified := false;
  end if;
  return new;
end;
$$;

-- Optional sign-up hook. Not attached to auth.users by this script; owners may
-- attach it after review. It never invents a blood group and never lists a new
-- user in the directory without consent.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, email, full_name, phone_number, blood_group, country, state, city, availability)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(meta ->> 'full_name', ''),
    coalesce(meta ->> 'phone_number', ''),
    case when public.is_valid_blood_group(meta ->> 'blood_group') then meta ->> 'blood_group' end,
    coalesce(meta ->> 'country', 'India'),
    coalesce(meta ->> 'state', ''),
    coalesce(meta ->> 'city', ''),
    'Unavailable'
  ) on conflict (id) do nothing;
  return new;
end;
$$;

-- The only way a browser creates a request: validates every field, applies
-- abuse limits, and writes the consent and the request in one transaction.
create or replace function public.create_pilot_request(
  p_partner_organization_id uuid,
  p_patient_name text,
  p_blood_group text,
  p_units integer,
  p_hospital_name text,
  p_city text,
  p_required_by timestamptz,
  p_emergency_level text,
  p_additional_notes text default null,
  p_user_agent text default null,
  p_idempotency_key uuid default null
)
returns public.blood_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := auth.uid();
  existing public.blood_requests;
  created public.blood_requests;
  new_consent_id uuid;
  recent_count integer;
begin
  if caller is null then
    raise exception 'Sign in before creating a request' using errcode = '42501';
  end if;
  -- SECURITY DEFINER bypasses the restrictive two-step policies, so check here.
  if not public.session_meets_mfa() then
    raise exception 'Enter your two-step verification code first' using errcode = '42501';
  end if;

  if p_idempotency_key is not null then
    select * into existing from public.blood_requests
    where requester_id = caller and idempotency_key = p_idempotency_key;
    if found then
      return existing;
    end if;
  end if;

  if not exists (select 1 from public.profiles where id = caller) then
    raise exception 'Complete your profile before creating a request' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.pilot_organizations
    where id = p_partner_organization_id and verification_status = 'VERIFIED'
  ) then
    raise exception 'Choose a verified pilot partner' using errcode = '22023';
  end if;
  if not public.is_valid_blood_group(p_blood_group) then
    raise exception 'Choose a valid blood group' using errcode = '22023';
  end if;
  if p_units is null or p_units < 1 or p_units > 10 then
    raise exception 'Units must be between 1 and 10' using errcode = '22023';
  end if;
  if p_emergency_level is null or p_emergency_level not in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') then
    raise exception 'Choose a valid urgency level' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_patient_name, ''))) not between 1 and 80 then
    raise exception 'Enter a patient reference of up to 80 characters' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_hospital_name, ''))) not between 2 and 160 then
    raise exception 'Enter the hospital or blood-bank name' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_city, ''))) not between 2 and 80 then
    raise exception 'Enter the city' using errcode = '22023';
  end if;
  if char_length(coalesce(p_additional_notes, '')) > 500 then
    raise exception 'Coordination notes are limited to 500 characters' using errcode = '22023';
  end if;
  if p_required_by is null or p_required_by <= now() or p_required_by > now() + interval '90 days' then
    raise exception 'Choose a required date and time within the next 90 days' using errcode = '22023';
  end if;

  -- Abuse controls: at most 5 new requests per hour per account, and no
  -- identical open request for the same hospital and blood group in 10 minutes.
  select count(*) into recent_count from public.blood_requests
  where requester_id = caller and created_at > now() - interval '1 hour';
  if recent_count >= 5 then
    raise exception 'Too many requests in the last hour. Contact the hospital directly.' using errcode = '54000';
  end if;
  if exists (
    select 1 from public.blood_requests
    where requester_id = caller
      and blood_group = p_blood_group
      and lower(btrim(hospital_name)) = lower(btrim(p_hospital_name))
      and status = 'DRAFT'
      and created_at > now() - interval '10 minutes'
  ) then
    raise exception 'An identical request was submitted a moment ago' using errcode = '23505';
  end if;

  insert into public.request_consents (requester_id, consent_version, user_agent)
  values (caller, 'pilot-v1', left(p_user_agent, 300))
  returning id into new_consent_id;

  insert into public.blood_requests (
    requester_id, partner_organization_id, consent_id, patient_name, blood_group,
    units, hospital_name, city, required_by, emergency_level, additional_notes,
    status, idempotency_key
  )
  values (
    caller, p_partner_organization_id, new_consent_id, btrim(p_patient_name), p_blood_group,
    p_units, btrim(p_hospital_name), btrim(p_city), p_required_by, p_emergency_level,
    nullif(btrim(coalesce(p_additional_notes, '')), ''), 'DRAFT', p_idempotency_key
  )
  returning * into created;

  return created;
end;
$$;

-- Request lifecycle guard: new requests start as DRAFT; only an active
-- coordinator with two-step verification (or the service role) may change one; MATCHED and later need a
-- current partner eligibility review and an approved match.
create or replace function public.enforce_blood_request_transition() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare is_coordinator boolean;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'DRAFT' then raise exception 'New pilot requests must start as DRAFT'; end if;
    return new;
  end if;
  select auth.role() = 'service_role' or public.is_active_coordinator(old.partner_organization_id) into is_coordinator;
  if not is_coordinator then raise exception 'Only an active coordinator with two-step verification can change a pilot request'; end if;
  if old.status in ('FULFILLED','CANCELLED') then raise exception 'Final pilot request states cannot be changed'; end if;
  if new.status is distinct from old.status then
    if old.status = 'DRAFT' and new.status not in ('REVIEWED','CANCELLED') then raise exception 'Invalid DRAFT transition'; end if;
    if old.status = 'REVIEWED' and new.status not in ('MATCHED','CANCELLED') then raise exception 'Invalid REVIEWED transition'; end if;
    if old.status = 'MATCHED' and new.status not in ('CONFIRMED','CANCELLED') then raise exception 'Invalid MATCHED transition'; end if;
    if old.status = 'CONFIRMED' and new.status not in ('FULFILLED','CANCELLED') then raise exception 'Invalid CONFIRMED transition'; end if;
    if old.status = 'OPEN' and new.status not in ('REVIEWED','CANCELLED') then raise exception 'Invalid OPEN transition'; end if;
  end if;
  if new.status in ('MATCHED','CONFIRMED','FULFILLED') and new.assigned_donor_id is null then raise exception 'An assigned donor is required after review'; end if;
  if new.status in ('MATCHED','CONFIRMED','FULFILLED') and not exists (
    select 1
    from public.match_approvals approval
    join public.donor_eligibility_reviews eligibility on eligibility.id = approval.eligibility_review_id
    where approval.blood_request_id = new.id
      and approval.donor_id = new.assigned_donor_id
      and approval.status = 'APPROVED'
      and eligibility.organization_id = new.partner_organization_id
      and eligibility.donor_id = new.assigned_donor_id
      and eligibility.status = 'APPROVED'
      and (eligibility.expires_at is null or eligibility.expires_at > now())
  ) then raise exception 'A current partner eligibility review and approved match are required'; end if;
  return new;
end;
$$;

-- Writes every request creation and change to request_audit_log.
create or replace function public.audit_blood_request_change() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.request_audit_log (blood_request_id, organization_id, actor_id, event_type, from_status, to_status, metadata)
  values (new.id, new.partner_organization_id, auth.uid(), case when tg_op = 'INSERT' then 'REQUEST_CREATED' else 'STATUS_CHANGED' end, case when tg_op = 'INSERT' then null else old.status end, new.status, jsonb_build_object('assigned_donor_changed', case when tg_op = 'INSERT' then false else old.assigned_donor_id is distinct from new.assigned_donor_id end));
  return new;
end;
$$;

-- create_pilot_request() counts recent requests, but two parallel calls can
-- both see a count below the limit. This re-checks under a per-user lock, so
-- the second call waits for the first to commit.
create or replace function public.enforce_request_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtext('bconnect:blood-request'), hashtext(new.requester_id::text));
  if (
    select count(*) from public.blood_requests
    where requester_id = new.requester_id and created_at > now() - interval '1 hour'
  ) >= 5 then
    raise exception 'Too many requests in the last hour. Contact the hospital directly.' using errcode = '54000';
  end if;
  return new;
end;
$$;

-- Stage timestamps and updated_at come from the database clock, never the
-- browser.
create or replace function public.stamp_blood_request_times()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  new.reviewed_at := case when new.status = 'REVIEWED' and old.status is distinct from 'REVIEWED' then now() else old.reviewed_at end;
  new.matched_at := case when new.status = 'MATCHED' and old.status is distinct from 'MATCHED' then now() else old.matched_at end;
  new.confirmed_at := case when new.status = 'CONFIRMED' and old.status is distinct from 'CONFIRMED' then now() else old.confirmed_at end;
  new.fulfilled_at := case when new.status = 'FULFILLED' and old.status is distinct from 'FULFILLED' then now() else old.fulfilled_at end;
  new.cancelled_at := case when new.status = 'CANCELLED' and old.status is distinct from 'CANCELLED' then now() else old.cancelled_at end;
  return new;
end;
$$;

-- True unless the account has a verified authenticator app and this session
-- has not entered its code yet. Used by a restrictive policy on every
-- user-data table and by the export and delete functions.
create or replace function public.session_meets_mfa()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors factor
      where factor.user_id = (select auth.uid()) and factor.status = 'verified'
    );
$$;

-- Every coordinator check: an ACTIVE membership of the partner AND a session
-- that passed two-step verification (JWT claim aal = aal2).
create or replace function public.is_active_coordinator(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    and exists (
      select 1 from public.coordinator_memberships membership
      where membership.organization_id = p_organization_id
        and membership.user_id = (select auth.uid())
        and membership.status = 'ACTIVE'
    );
$$;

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
    'format', 'b-connect-export-v1',
    'profile', (select to_jsonb(p) - 'is_admin' from public.profiles p where p.id = uid),
    'blood_requests', coalesce((
      select jsonb_agg(to_jsonb(r) - 'idempotency_key' order by r.created_at)
      from public.blood_requests r where r.requester_id = uid), '[]'::jsonb),
    'request_consents', coalesce((
      select jsonb_agg(jsonb_build_object('consent_version', c.consent_version, 'accepted_at', c.accepted_at) order by c.accepted_at)
      from public.request_consents c where c.requester_id = uid), '[]'::jsonb),
    'notifications', coalesce((
      select jsonb_agg(jsonb_build_object('title', n.title, 'body', n.body, 'status', n.status, 'created_at', n.created_at) order by n.created_at)
      from public.notifications n where n.user_id = uid), '[]'::jsonb),
    'donation_history', coalesce((
      select jsonb_agg(to_jsonb(d) - 'donor_id' order by d.donation_date)
      from public.donation_history d where d.donor_id = uid), '[]'::jsonb),
    'donation_requests', coalesce((
      select jsonb_agg(jsonb_build_object('role', case when q.requester_id = uid then 'requester' else 'donor' end,
        'blood_group', q.blood_group, 'hospital_name', q.hospital_name, 'units', q.units, 'status', q.status, 'created_at', q.created_at) order by q.created_at)
      from public.donation_requests q where q.requester_id = uid or q.donor_id = uid), '[]'::jsonb),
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

-- Erases the signed-in user and their data. Refuses while patient care
-- depends on the account (active coordinator, request in progress, current match).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in to delete your account' using errcode = '42501';
  end if;
  if not public.session_meets_mfa() then
    raise exception 'Enter your two-step verification code first' using errcode = '42501';
  end if;
  if exists (select 1 from public.coordinator_memberships where user_id = uid and status = 'ACTIVE') then
    raise exception 'You are an active partner coordinator. Ask your partner to remove your coordinator access first.';
  end if;
  if exists (select 1 from public.blood_requests where requester_id = uid and status in ('DRAFT', 'OPEN', 'REVIEWED', 'MATCHED', 'CONFIRMED')) then
    raise exception 'You have a blood request in progress. Ask the partner coordinator to close it, then delete your account.';
  end if;
  if exists (select 1 from public.blood_requests where assigned_donor_id = uid and status in ('MATCHED', 'CONFIRMED')) then
    raise exception 'You are the matched donor for a request in progress. Ask the partner coordinator to release you first.';
  end if;
  -- A request a partner has reviewed is part of the partner's records (audit
  -- log, approvals, released contacts). Self-service deletion never erases
  -- that history; the partner and the project owner handle such requests.
  if exists (
    select 1 from public.blood_requests r
    where r.requester_id = uid
      and (r.reviewed_at is not null or r.matched_at is not null or r.fulfilled_at is not null
           or exists (select 1 from public.match_approvals a where a.blood_request_id = r.id)
           or exists (select 1 from public.contact_releases c where c.blood_request_id = r.id))
  ) then
    raise exception 'A partner hospital has records of a request you made, so your account cannot be deleted here. Contact the partner or B Connect to close it.';
  end if;
  begin
    -- Only requests no partner has reviewed remain; remove them first, as
    -- they reference the consents, which are removed next.
    delete from public.blood_requests where requester_id = uid;
    delete from public.request_consents where requester_id = uid;
    -- Removes the sign-in identity; profiles and the rest follow by cascade.
    delete from auth.users where id = uid;
  exception when foreign_key_violation then
    raise exception 'A partner keeps a donation record linked to your account. Contact the partner to close it, then try again.';
  end;
end;
$$;

-- Read-only check for the coordinator screen: does this request have its
-- protected approvals? Returns false for anyone who is not its coordinator.
create or replace function public.coordinator_match_ready(p_request_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  target public.blood_requests;
begin
  select * into target from public.blood_requests where id = p_request_id;
  if not found then
    return false;
  end if;
  if not public.is_active_coordinator(target.partner_organization_id) then
    return false;
  end if;
  return target.assigned_donor_id is not null and exists (
    select 1
    from public.match_approvals approval
    join public.donor_eligibility_reviews eligibility on eligibility.id = approval.eligibility_review_id
    where approval.blood_request_id = target.id
      and approval.donor_id = target.assigned_donor_id
      and approval.status = 'APPROVED'
      and eligibility.organization_id = target.partner_organization_id
      and eligibility.donor_id = target.assigned_donor_id
      and eligibility.status = 'APPROVED'
      and (eligibility.expires_at is null or eligibility.expires_at > now())
  );
end;
$$;

-- At most three pending partner applications per applicant, serialised per
-- user so parallel submissions cannot all pass the count.
create or replace function public.limit_pending_organization_applications()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtext('bconnect:partner-application'), hashtext(new.applicant_id::text));
  if (
    select count(*) from public.organization_applications
    where applicant_id = new.applicant_id and review_status in ('PENDING', 'UNDER_REVIEW')
  ) >= 3 then
    raise exception 'You already have pending partner applications under review' using errcode = '54000';
  end if;
  return new;
end;
$$;

-- Function privileges: trigger functions are never callable directly; the
-- RPCs are callable by signed-in users only.
revoke all on function public.sync_donor_directory_from_profile() from public, anon, authenticated;
revoke all on function public.bind_profile_email_to_identity() from public, anon, authenticated;
revoke all on function public.reset_verification_on_identity_change() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.enforce_blood_request_transition() from public, anon, authenticated;
revoke all on function public.audit_blood_request_change() from public, anon, authenticated;
revoke all on function public.enforce_request_rate_limit() from public, anon, authenticated;
revoke all on function public.stamp_blood_request_times() from public, anon, authenticated;
revoke all on function public.limit_pending_organization_applications() from public, anon, authenticated;
revoke all on function public.create_pilot_request(uuid, text, text, integer, text, text, timestamptz, text, text, text, uuid) from public, anon;
grant execute on function public.create_pilot_request(uuid, text, text, integer, text, text, timestamptz, text, text, text, uuid) to authenticated;
revoke all on function public.coordinator_match_ready(uuid) from public, anon;
grant execute on function public.coordinator_match_ready(uuid) to authenticated;
revoke all on function public.is_active_coordinator(uuid) from public, anon;
grant execute on function public.is_active_coordinator(uuid) to authenticated;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.session_meets_mfa() from public, anon;
grant execute on function public.session_meets_mfa() to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Triggers
-- -----------------------------------------------------------------------------

create or replace trigger profiles_bind_email
before insert or update of email on public.profiles
for each row execute function public.bind_profile_email_to_identity();

create or replace trigger profiles_reset_verification
before update of blood_group, date_of_birth on public.profiles
for each row execute function public.reset_verification_on_identity_change();

create or replace trigger profiles_sync_donor_directory
after insert or update of blood_group, city, availability, verified, donation_count
on public.profiles
for each row execute function public.sync_donor_directory_from_profile();

create or replace trigger blood_request_transition_guard
before insert or update on public.blood_requests
for each row execute function public.enforce_blood_request_transition();

create or replace trigger blood_requests_rate_limit
before insert on public.blood_requests
for each row execute function public.enforce_request_rate_limit();

create or replace trigger blood_requests_stamp_times
before update on public.blood_requests
for each row execute function public.stamp_blood_request_times();

create or replace trigger blood_request_audit
after insert or update on public.blood_requests
for each row execute function public.audit_blood_request_change();

create or replace trigger organization_applications_pending_cap
before insert on public.organization_applications
for each row execute function public.limit_pending_organization_applications();

-- Directory rows for profiles that existed before the trigger (adds missing
-- rows only; never changes or removes existing ones).
insert into public.donor_directory (user_id, display_name, blood_group, city, availability, verified, donation_count, updated_at)
select
  id,
  'Donor ' || left(id::text, 8),
  blood_group,
  nullif(btrim(city), ''),
  case when availability = 'Available' then 'Available' else 'Unavailable' end,
  coalesce(verified, false),
  greatest(coalesce(donation_count, 0), 0),
  now()
from public.profiles
where public.is_valid_blood_group(blood_group)
on conflict (user_id) do nothing;

-- -----------------------------------------------------------------------------
-- 6. Row-level security and table privileges
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.pilot_organizations enable row level security;
alter table public.request_consents enable row level security;
alter table public.blood_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.donation_history enable row level security;
alter table public.donor_directory enable row level security;
alter table public.donation_requests enable row level security;
alter table public.organization_applications enable row level security;
alter table public.coordinator_memberships enable row level security;
alter table public.donor_eligibility_reviews enable row level security;
alter table public.contact_releases enable row level security;
alter table public.match_approvals enable row level security;
alter table public.request_audit_log enable row level security;

-- Start from nothing for the browser roles, then grant exactly what the app
-- needs. Anonymous visitors get no table access at all. (service_role and the
-- table owner are not affected.)
revoke all on table
  public.profiles, public.pilot_organizations, public.request_consents,
  public.blood_requests, public.notifications, public.donation_history,
  public.donor_directory, public.donation_requests, public.organization_applications,
  public.coordinator_memberships, public.donor_eligibility_reviews,
  public.contact_releases, public.match_approvals, public.request_audit_log
from anon, authenticated;

-- profiles: own row only (see policies); never is_admin; never set verified,
-- points, badges, donation_count or last_donation_date from the browser.
grant select (id, email, full_name, phone_number, blood_group, date_of_birth,
  last_donation_date, country, state, city, availability, donation_count, points,
  badges, verified, avatar_url, address_line1, additional_info, created_at, updated_at)
  on public.profiles to authenticated;
grant insert (id, email, full_name, phone_number, blood_group, date_of_birth,
  country, state, city, availability, avatar_url, address_line1, additional_info)
  on public.profiles to authenticated;
grant update (full_name, phone_number, blood_group, date_of_birth, country,
  state, city, availability, avatar_url, address_line1, additional_info)
  on public.profiles to authenticated;

-- donor_directory: the pseudonymous columns only (no last_donation_date).
grant select (user_id, display_name, blood_group, city, availability, verified, donation_count, updated_at)
  on public.donor_directory to authenticated;

-- blood_requests: read; coordinators update workflow columns. No direct
-- insert: requests are created through create_pilot_request().
grant select on public.blood_requests to authenticated;
grant update (status, assigned_donor_id, reviewed_at, matched_at, confirmed_at,
  fulfilled_at, cancelled_at, escalation_owner, updated_at)
  on public.blood_requests to authenticated;

-- notifications: read, and mark as read.
grant select on public.notifications to authenticated;
grant update (status) on public.notifications to authenticated;

-- partner applications: submit the form fields only, never review metadata.
grant select on public.organization_applications to authenticated;
grant insert (applicant_id, legal_name, public_name, city, registration_reference, attestation)
  on public.organization_applications to authenticated;

-- Read-only for the browser (rows are further limited by the policies).
grant select on public.donation_history to authenticated;
grant select on public.donation_requests to authenticated;
grant select on public.pilot_organizations to authenticated;
grant select on public.coordinator_memberships to authenticated;
grant select on public.request_consents to authenticated;
grant select on public.contact_releases to authenticated;
grant select on public.request_audit_log to authenticated;
-- donor_eligibility_reviews and match_approvals: no browser access at all.

-- -----------------------------------------------------------------------------
-- 7. Row-level security policies
-- -----------------------------------------------------------------------------

-- Creates a policy, or brings an existing one with the same name up to date
-- with ALTER POLICY (never DROP). Temporary: removed when the session ends.
create or replace function pg_temp.bconnect_policy(
  p_table text, p_name text, p_command text, p_using text, p_check text default null
) returns void language plpgsql as $f$
declare
  clauses text := coalesce(' using (' || p_using || ')', '') || coalesce(' with check (' || p_check || ')', '');
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = p_table and policyname = p_name) then
    execute format('alter policy %I on public.%I to authenticated', p_name, p_table) || clauses;
  else
    execute format('create policy %I on public.%I as permissive for %s to authenticated', p_name, p_table, p_command) || clauses;
  end if;
end;
$f$;

-- profiles: each user sees and edits only their own profile.
select pg_temp.bconnect_policy('profiles', 'profiles_select_self', 'select', $p$(select auth.uid()) = id$p$);
select pg_temp.bconnect_policy('profiles', 'profiles_insert_self', 'insert', null, $p$(select auth.uid()) = id$p$);
select pg_temp.bconnect_policy('profiles', 'profiles_update_self', 'update', $p$(select auth.uid()) = id$p$, $p$(select auth.uid()) = id$p$);

-- donor_directory: other members see only donors who chose to be listed;
-- everyone sees their own entry.
select pg_temp.bconnect_policy('donor_directory', 'donor_directory_read_available', 'select',
  $p$availability = 'Available' or user_id = (select auth.uid())$p$);

-- blood_requests: the requester and the partner's active coordinators
-- (who must have signed in with two-step verification).
select pg_temp.bconnect_policy('blood_requests', 'blood_requests_read_requester_or_coordinator', 'select', $p$
  requester_id = (select auth.uid()) or public.is_active_coordinator(partner_organization_id)
$p$);
-- Kept as a second line of defence; there is no browser insert grant.
select pg_temp.bconnect_policy('blood_requests', 'blood_requests_create_draft_with_consent', 'insert', null, $p$
  requester_id = (select auth.uid()) and status = 'DRAFT'
  and exists (select 1 from public.pilot_organizations organization where organization.id = partner_organization_id and organization.verification_status = 'VERIFIED')
  and exists (select 1 from public.request_consents consent where consent.id = consent_id and consent.requester_id = (select auth.uid()) and consent.consent_version = 'pilot-v1')
$p$);
select pg_temp.bconnect_policy('blood_requests', 'blood_requests_update_active_coordinator', 'update', $p$
  public.is_active_coordinator(partner_organization_id)
$p$, $p$
  public.is_active_coordinator(partner_organization_id)
$p$);

-- notifications: own alerts only; may update (mark read) own alerts.
select pg_temp.bconnect_policy('notifications', 'notifications_read_self', 'select', $p$(select auth.uid()) = user_id$p$);
select pg_temp.bconnect_policy('notifications', 'notifications_update_self', 'update', $p$(select auth.uid()) = user_id$p$, $p$(select auth.uid()) = user_id$p$);

-- donation_history: own records only.
select pg_temp.bconnect_policy('donation_history', 'donation_history_read_self', 'select', $p$(select auth.uid()) = donor_id$p$);

-- donation_requests (read-only by grants): participants only.
select pg_temp.bconnect_policy('donation_requests', 'donation_requests_read_participants', 'select',
  $p$(select auth.uid()) = requester_id or (select auth.uid()) = donor_id$p$);
select pg_temp.bconnect_policy('donation_requests', 'donation_requests_create_self', 'insert', null,
  $p$(select auth.uid()) = requester_id and (select auth.uid()) <> donor_id and status = 'PENDING'$p$);
select pg_temp.bconnect_policy('donation_requests', 'donation_requests_update_donor_status', 'update',
  $p$(select auth.uid()) = donor_id$p$, $p$(select auth.uid()) = donor_id$p$);

-- Partner pilot tables
select pg_temp.bconnect_policy('pilot_organizations', 'pilot_organizations_read_verified', 'select', $p$verification_status = 'VERIFIED'$p$);
select pg_temp.bconnect_policy('organization_applications', 'organization_applications_read_own', 'select', $p$(select auth.uid()) = applicant_id$p$);
select pg_temp.bconnect_policy('organization_applications', 'organization_applications_create_own', 'insert', null,
  $p$(select auth.uid()) = applicant_id and review_status = 'PENDING'$p$);
select pg_temp.bconnect_policy('coordinator_memberships', 'coordinator_memberships_read_own', 'select', $p$(select auth.uid()) = user_id$p$);
select pg_temp.bconnect_policy('request_consents', 'request_consents_read_own', 'select', $p$(select auth.uid()) = requester_id$p$);
-- Kept as a second line of defence; there is no browser insert grant.
select pg_temp.bconnect_policy('request_consents', 'request_consents_create_own', 'insert', null,
  $p$(select auth.uid()) = requester_id and consent_version = 'pilot-v1'$p$);
-- Released phone numbers: the two parties, and only until the release expires.
select pg_temp.bconnect_policy('contact_releases', 'contact_releases_read_participants', 'select', $p$
  ((select auth.uid()) = requester_id or (select auth.uid()) = donor_id)
  and (expires_at is null or expires_at > now())
$p$);
select pg_temp.bconnect_policy('request_audit_log', 'audit_log_read_requester_or_coordinator', 'select', $p$
  exists (select 1 from public.blood_requests request where request.id = blood_request_id and request.requester_id = (select auth.uid()))
  or public.is_active_coordinator(organization_id)
$p$);
-- Accounts with an authenticator app: a password-only session can do nothing.
-- Restrictive policies are ANDed with the ones above; created once, never dropped.
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'donor_directory', 'blood_requests', 'notifications', 'donation_history',
    'donation_requests', 'organization_applications', 'coordinator_memberships',
    'request_consents', 'contact_releases', 'request_audit_log'
  ] loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = t || '_require_mfa') then
      execute format('create policy %I on public.%I as restrictive for all to authenticated using (public.session_meets_mfa()) with check (public.session_meets_mfa())', t || '_require_mfa', t);
    end if;
  end loop;
end;
$$;

-- donor_eligibility_reviews and match_approvals: RLS on, no policies, so the
-- browser cannot read or write them (the Security Advisor lists this as info).

-- -----------------------------------------------------------------------------
-- 8. Realtime: deliver new notifications to the signed-in user
-- -----------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
     ) then
    execute 'alter publication supabase_realtime add table public.notifications';
  end if;
end;
$$;

commit;

-- -----------------------------------------------------------------------------
-- Summary (read-only). Expected on a correct install:
--   tables 14, rls_enabled 14, policies 32, functions 16, triggers 8,
--   realtime_notifications true, anon_table_grants 0, unexpected_policies none
-- -----------------------------------------------------------------------------

with bc_tables(name) as (
  values ('profiles'), ('pilot_organizations'), ('request_consents'), ('blood_requests'),
         ('notifications'), ('donation_history'), ('donor_directory'), ('donation_requests'),
         ('organization_applications'), ('coordinator_memberships'), ('donor_eligibility_reviews'),
         ('contact_releases'), ('match_approvals'), ('request_audit_log')
), bc_policies(name) as (
  values ('profiles_select_self'), ('profiles_insert_self'), ('profiles_update_self'),
         ('donor_directory_read_available'), ('blood_requests_read_requester_or_coordinator'),
         ('blood_requests_create_draft_with_consent'), ('blood_requests_update_active_coordinator'),
         ('notifications_read_self'), ('notifications_update_self'), ('donation_history_read_self'),
         ('donation_requests_read_participants'), ('donation_requests_create_self'),
         ('donation_requests_update_donor_status'), ('pilot_organizations_read_verified'),
         ('organization_applications_read_own'), ('organization_applications_create_own'),
         ('coordinator_memberships_read_own'), ('request_consents_read_own'),
         ('request_consents_create_own'), ('contact_releases_read_participants'),
         ('audit_log_read_requester_or_coordinator'),
         ('profiles_require_mfa'),
         ('donor_directory_require_mfa'),
         ('blood_requests_require_mfa'),
         ('notifications_require_mfa'),
         ('donation_history_require_mfa'),
         ('donation_requests_require_mfa'),
         ('organization_applications_require_mfa'),
         ('coordinator_memberships_require_mfa'),
         ('request_consents_require_mfa'),
         ('contact_releases_require_mfa'),
         ('request_audit_log_require_mfa')
)
select
  (select count(*) from pg_tables t join bc_tables b on b.name = t.tablename where t.schemaname = 'public') as tables,
  (select count(*) from pg_tables t join bc_tables b on b.name = t.tablename where t.schemaname = 'public' and t.rowsecurity) as rls_enabled,
  (select count(*) from pg_policies p join bc_policies b on b.name = p.policyname where p.schemaname = 'public') as policies,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (
     'is_valid_blood_group', 'sync_donor_directory_from_profile', 'bind_profile_email_to_identity',
     'reset_verification_on_identity_change', 'handle_new_user', 'create_pilot_request',
     'enforce_blood_request_transition', 'audit_blood_request_change', 'enforce_request_rate_limit',
     'stamp_blood_request_times', 'coordinator_match_ready', 'limit_pending_organization_applications',
     'is_active_coordinator', 'export_my_data', 'delete_my_account', 'session_meets_mfa')) as functions,
  (select count(*) from pg_trigger where not tgisinternal and tgname in (
     'profiles_bind_email', 'profiles_reset_verification', 'profiles_sync_donor_directory',
     'blood_request_transition_guard', 'blood_requests_rate_limit', 'blood_requests_stamp_times',
     'blood_request_audit', 'organization_applications_pending_cap')) as triggers,
  exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') as realtime_notifications,
  (select count(*) from information_schema.role_table_grants g join bc_tables b on b.name = g.table_name
     where g.table_schema = 'public' and g.grantee = 'anon') as anon_table_grants,
  coalesce((select string_agg(p.tablename || '.' || p.policyname, ', ' order by p.tablename, p.policyname)
     from pg_policies p join bc_tables b on b.name = p.tablename
     where p.schemaname = 'public' and p.policyname not in (select name from bc_policies)), 'none') as unexpected_policies;
