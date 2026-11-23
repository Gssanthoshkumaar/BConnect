-- B Connect audit remediation (2026-11-23).
-- Apply after 20260814163946_bconnect_security_baseline.sql and
-- 20260814172516_pilot_coordination.sql with `supabase db push`.
--
-- Fixes:
--   * blood requests: a typed `required_by` deadline, server-side field limits,
--     and one atomic, rate-limited, idempotent `create_pilot_request` RPC that
--     writes the consent and the request in the same transaction.
--   * profiles: only the eight real blood groups are accepted, invalid legacy
--     values (for example "O++") are repaired, and the profile email is always
--     taken from the authenticated identity rather than the browser.
--   * donor directory: unknown blood groups are never published as "O+", and the
--     last-donation date (health-adjacent) is no longer exposed to other users.
--   * notifications: participants can mark their own alerts read, legacy
--     browser-insert policies are removed, and Realtime delivery is enabled.
--   * partner applications: field limits and a pending-application cap.
--   * coordinators: a read-only readiness check for the protected match step.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_valid_blood_group(value text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select coalesce(value in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'), false)
$$;

-- ---------------------------------------------------------------------------
-- Profiles: valid blood groups and identity-bound email
-- ---------------------------------------------------------------------------

-- Repair the registration bug that concatenated "O+" and "+" into "O++".
update public.profiles
set blood_group = regexp_replace(blood_group, '^(A|B|AB|O)([+-])\2$', '\1\2')
where blood_group ~ '^(A|B|AB|O)([+-])\2$';

-- Anything else that is not a real blood group becomes unknown, never "O+".
update public.profiles
set blood_group = null
where blood_group is not null and not public.is_valid_blood_group(blood_group);

alter table public.profiles alter column blood_group drop default;
alter table public.profiles drop constraint if exists profiles_blood_group_valid;
alter table public.profiles add constraint profiles_blood_group_valid
  check (blood_group is null or public.is_valid_blood_group(blood_group));

alter table public.profiles drop constraint if exists profiles_availability_valid;
alter table public.profiles add constraint profiles_availability_valid
  check (availability is null or availability in ('Available', 'Unavailable')) not valid;
update public.profiles set availability = 'Unavailable'
where availability is not null and availability not in ('Available', 'Unavailable');
alter table public.profiles validate constraint profiles_availability_valid;

alter table public.profiles drop constraint if exists profiles_text_limits;
alter table public.profiles add constraint profiles_text_limits check (
  char_length(coalesce(full_name, '')) <= 120
  and char_length(coalesce(phone_number, '')) <= 20
  and char_length(coalesce(country, '')) <= 80
  and char_length(coalesce(state, '')) <= 80
  and char_length(coalesce(city, '')) <= 80
  and char_length(coalesce(address_line1, '')) <= 200
  and char_length(coalesce(additional_info, '')) <= 1000
) not valid;

-- The email column is always copied from auth.users so a direct API caller
-- cannot provision a profile that claims somebody else's address.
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
  if identity_email is not null then
    new.email := identity_email;
  end if;
  return new;
end;
$$;

revoke all on function public.bind_profile_email_to_identity() from public, anon, authenticated;
drop trigger if exists profiles_bind_email on public.profiles;
create trigger profiles_bind_email
before insert or update of email on public.profiles
for each row execute function public.bind_profile_email_to_identity();

-- ---------------------------------------------------------------------------
-- Donor directory: no fabricated blood groups, no health-adjacent dates
-- ---------------------------------------------------------------------------

alter table public.donor_directory alter column blood_group drop default;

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

revoke all on function public.sync_donor_directory_from_profile() from public, anon, authenticated;

drop trigger if exists profiles_sync_donor_directory on public.profiles;
create trigger profiles_sync_donor_directory
after insert or update of blood_group, city, availability, verified, donation_count
on public.profiles
for each row execute function public.sync_donor_directory_from_profile();

-- Re-project existing rows with the corrected rules.
delete from public.donor_directory directory
using public.profiles profile
where profile.id = directory.user_id
  and not public.is_valid_blood_group(profile.blood_group);

update public.donor_directory directory
set blood_group = profile.blood_group,
    availability = case when profile.availability = 'Available' then 'Available' else 'Unavailable' end,
    last_donation_date = null,
    updated_at = now()
from public.profiles profile
where profile.id = directory.user_id;

alter table public.donor_directory drop constraint if exists donor_directory_blood_group_valid;
alter table public.donor_directory add constraint donor_directory_blood_group_valid
  check (public.is_valid_blood_group(blood_group));

-- Other users may read only the pseudonymous projection, not dates.
revoke select on public.donor_directory from authenticated;
grant select (user_id, display_name, blood_group, city, availability, verified, donation_count, updated_at)
  on public.donor_directory to authenticated;

-- ---------------------------------------------------------------------------
-- Blood requests: typed deadline, limits, idempotency, atomic RPC
-- ---------------------------------------------------------------------------

alter table public.blood_requests add column if not exists required_by timestamptz;
alter table public.blood_requests add column if not exists idempotency_key uuid;
create unique index if not exists blood_requests_requester_idempotency_idx
  on public.blood_requests (requester_id, idempotency_key)
  where idempotency_key is not null;

alter table public.blood_requests drop constraint if exists blood_requests_field_limits;
alter table public.blood_requests add constraint blood_requests_field_limits check (
  public.is_valid_blood_group(blood_group)
  and char_length(btrim(hospital_name)) between 2 and 160
  and char_length(btrim(city)) between 2 and 80
  and (patient_name is null or char_length(btrim(patient_name)) between 1 and 80)
  and (additional_notes is null or char_length(additional_notes) <= 500)
  and (hospital_address is null or char_length(hospital_address) <= 200)
) not valid;

-- Browsers create requests only through the RPC below, so the consent row and
-- the request are written atomically and rate limits cannot be bypassed.
revoke insert on public.blood_requests from authenticated;
revoke insert on public.request_consents from authenticated;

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

revoke all on function public.create_pilot_request(uuid, text, text, integer, text, text, timestamptz, text, text, text, uuid) from public, anon;
grant execute on function public.create_pilot_request(uuid, text, text, integer, text, text, timestamptz, text, text, text, uuid) to authenticated;

-- The original guard rejected every update that kept the same status, so a
-- coordinator could not record an escalation owner or the protected workflow
-- could not assign a donor before matching, even though those columns are
-- granted. Same-status updates are now allowed for non-final requests; the
-- approved-match requirement still applies to MATCHED and later states.
create or replace function public.enforce_blood_request_transition() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare is_coordinator boolean;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'DRAFT' then raise exception 'New pilot requests must start as DRAFT'; end if;
    return new;
  end if;
  select auth.role() = 'service_role' or exists (select 1 from public.coordinator_memberships membership where membership.organization_id = old.partner_organization_id and membership.user_id = auth.uid() and membership.status = 'ACTIVE') into is_coordinator;
  if not is_coordinator then raise exception 'Only an active coordinator can change a pilot request'; end if;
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

revoke all on function public.enforce_blood_request_transition() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Coordinator readiness check for the protected match step
-- ---------------------------------------------------------------------------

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
  if not exists (
    select 1 from public.coordinator_memberships membership
    where membership.organization_id = target.partner_organization_id
      and membership.user_id = auth.uid()
      and membership.status = 'ACTIVE'
  ) then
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

revoke all on function public.coordinator_match_ready(uuid) from public, anon;
grant execute on function public.coordinator_match_ready(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Notifications: read state, no browser inserts, Realtime delivery
-- ---------------------------------------------------------------------------

update public.notifications set status = 'read' where status not in ('unread', 'read');
alter table public.notifications drop constraint if exists notifications_status_valid;
alter table public.notifications add constraint notifications_status_valid
  check (status in ('unread', 'read'));

drop policy if exists "Authenticated users can insert notifications" on public.notifications;
drop policy if exists "Users can view their notifications" on public.notifications;
revoke insert, delete on public.notifications from authenticated;
grant update (status) on public.notifications to authenticated;

drop policy if exists notifications_update_self on public.notifications;
create policy notifications_update_self on public.notifications
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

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

-- ---------------------------------------------------------------------------
-- Partner applications: field limits and pending cap
-- ---------------------------------------------------------------------------

alter table public.organization_applications drop constraint if exists organization_applications_field_limits;
alter table public.organization_applications add constraint organization_applications_field_limits check (
  char_length(btrim(legal_name)) between 2 and 160
  and char_length(btrim(public_name)) between 2 and 120
  and char_length(btrim(city)) between 2 and 80
  and char_length(btrim(registration_reference)) between 3 and 80
  and char_length(attestation) <= 400
) not valid;

create or replace function public.limit_pending_organization_applications()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (
    select count(*) from public.organization_applications
    where applicant_id = new.applicant_id and review_status in ('PENDING', 'UNDER_REVIEW')
  ) >= 3 then
    raise exception 'You already have pending partner applications under review' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke all on function public.limit_pending_organization_applications() from public, anon, authenticated;
drop trigger if exists organization_applications_pending_cap on public.organization_applications;
create trigger organization_applications_pending_cap
before insert on public.organization_applications
for each row execute function public.limit_pending_organization_applications();
