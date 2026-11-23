-- Second-pass audit hardening (2026-11-24).
--
--   * profiles: a donor who edits their own blood group or date of birth loses
--     the partner-reviewed flag, so the directory never shows a self-edited
--     group as verified. New rows default to Unavailable (explicit opt-in).
--   * profiles.email: an identity without an email gets a placeholder it owns
--     instead of whatever address the client sent (no squatting).
--   * contact_releases: expired releases are no longer readable.
--   * organization_applications: applicants may only write the form fields,
--     never review metadata.
--   * Rate limits are serialised per user with an advisory lock, so parallel
--     calls cannot all pass the count check.
--   * Workflow timestamps (reviewed_at ... cancelled_at, updated_at) are set by
--     the database clock, not the browser.
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

alter table public.profiles alter column availability set default 'Unavailable';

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

revoke all on function public.reset_verification_on_identity_change() from public, anon, authenticated;
drop trigger if exists profiles_reset_verification on public.profiles;
create trigger profiles_reset_verification
before update of blood_group, date_of_birth on public.profiles
for each row execute function public.reset_verification_on_identity_change();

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

revoke all on function public.bind_profile_email_to_identity() from public, anon, authenticated;

-- Kept for owners who attach it to auth.users later. It never invents a blood
-- group and never lists a new user in the directory without consent.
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

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Contact releases expire
-- ---------------------------------------------------------------------------

drop policy if exists contact_releases_read_participants on public.contact_releases;
create policy contact_releases_read_participants on public.contact_releases
  for select to authenticated
  using (
    ((select auth.uid()) = requester_id or (select auth.uid()) = donor_id)
    and (expires_at is null or expires_at > now())
  );

-- ---------------------------------------------------------------------------
-- Partner applications: form fields only
-- ---------------------------------------------------------------------------

revoke insert on public.organization_applications from authenticated;
grant insert (applicant_id, legal_name, public_name, city, registration_reference, attestation)
  on public.organization_applications to authenticated;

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

revoke all on function public.limit_pending_organization_applications() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Blood requests: serialised rate limit and server-side timestamps
-- ---------------------------------------------------------------------------

-- create_pilot_request already counts recent requests, but two parallel calls
-- can both see a count below the limit. This trigger re-checks under a
-- per-user lock, so the second call waits for the first to commit.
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

revoke all on function public.enforce_request_rate_limit() from public, anon, authenticated;
drop trigger if exists blood_requests_rate_limit on public.blood_requests;
create trigger blood_requests_rate_limit
before insert on public.blood_requests
for each row execute function public.enforce_request_rate_limit();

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

revoke all on function public.stamp_blood_request_times() from public, anon, authenticated;
drop trigger if exists blood_requests_stamp_times on public.blood_requests;
create trigger blood_requests_stamp_times
before update on public.blood_requests
for each row execute function public.stamp_blood_request_times();
