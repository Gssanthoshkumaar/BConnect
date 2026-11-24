-- Privacy rights and coordinator two-step login (2026-11-24).
--
--   * export_my_data(): everything the database holds about the signed-in
--     user, as one JSON document (Digital Personal Data Protection Act 2023:
--     right to a summary of personal data).
--   * delete_my_account(): erases the signed-in user and their data (right to
--     erasure). It refuses while live patient care depends on the account
--     (an active coordinator role, a request in progress, a current match)
--     and never erases request history a partner has reviewed.
--   * is_active_coordinator(): every coordinator check now also requires a
--     session that passed two-step verification (JWT claim aal = aal2), so a
--     stolen coordinator password alone cannot read or change requests.
--   * session_meets_mfa(): an account that has an authenticator app set up
--     can do nothing with a password-only session: a restrictive policy on
--     every user-data table, and the export, delete and request functions,
--     require the 6-digit code first. Accounts without two-step are unaffected.
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- Two-step verification is enforced by the database, not only the app
-- ---------------------------------------------------------------------------

-- True unless the signed-in account has a verified authenticator app and this
-- session has not entered its code yet (Supabase's recommended MFA rule).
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

revoke all on function public.session_meets_mfa() from public, anon;
grant execute on function public.session_meets_mfa() to authenticated;

-- A restrictive policy is ANDed with the existing ones: it can only narrow
-- access. Created once per table, never dropped.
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

-- ---------------------------------------------------------------------------
-- Data export
-- ---------------------------------------------------------------------------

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

revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ---------------------------------------------------------------------------
-- Account deletion
-- ---------------------------------------------------------------------------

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

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Coordinators must use two-step verification
-- ---------------------------------------------------------------------------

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

revoke all on function public.is_active_coordinator(uuid) from public, anon;
grant execute on function public.is_active_coordinator(uuid) to authenticated;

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

revoke all on function public.enforce_blood_request_transition() from public, anon, authenticated;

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

revoke all on function public.coordinator_match_ready(uuid) from public, anon;
grant execute on function public.coordinator_match_ready(uuid) to authenticated;

-- Policies are altered in place (never dropped), so access is never open
-- between statements.
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'blood_requests' and policyname = 'blood_requests_read_requester_or_coordinator') then
    alter policy blood_requests_read_requester_or_coordinator on public.blood_requests to authenticated
      using (requester_id = (select auth.uid()) or public.is_active_coordinator(partner_organization_id));
  else
    create policy blood_requests_read_requester_or_coordinator on public.blood_requests as permissive for select to authenticated
      using (requester_id = (select auth.uid()) or public.is_active_coordinator(partner_organization_id));
  end if;

  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'blood_requests' and policyname = 'blood_requests_update_active_coordinator') then
    alter policy blood_requests_update_active_coordinator on public.blood_requests to authenticated
      using (public.is_active_coordinator(partner_organization_id))
      with check (public.is_active_coordinator(partner_organization_id));
  else
    create policy blood_requests_update_active_coordinator on public.blood_requests as permissive for update to authenticated
      using (public.is_active_coordinator(partner_organization_id))
      with check (public.is_active_coordinator(partner_organization_id));
  end if;

  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'request_audit_log' and policyname = 'audit_log_read_requester_or_coordinator') then
    alter policy audit_log_read_requester_or_coordinator on public.request_audit_log to authenticated
      using (
        exists (select 1 from public.blood_requests request where request.id = blood_request_id and request.requester_id = (select auth.uid()))
        or public.is_active_coordinator(organization_id)
      );
  else
    create policy audit_log_read_requester_or_coordinator on public.request_audit_log as permissive for select to authenticated
      using (
        exists (select 1 from public.blood_requests request where request.id = blood_request_id and request.requester_id = (select auth.uid()))
        or public.is_active_coordinator(organization_id)
      );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Requests also need the two-step code for accounts that have it
-- ---------------------------------------------------------------------------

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

revoke all on function public.create_pilot_request(uuid, text, text, integer, text, text, timestamptz, text, text, text, uuid) from public, anon;
grant execute on function public.create_pilot_request(uuid, text, text, integer, text, text, timestamptz, text, text, text, uuid) to authenticated;
