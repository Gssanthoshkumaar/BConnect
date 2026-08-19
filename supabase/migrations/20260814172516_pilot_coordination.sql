-- Controlled single-partner pilot. Provisioning and document review use a
-- trusted server-side role; they are intentionally unavailable to the browser.
create table if not exists public.pilot_organizations (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  display_name text not null,
  city text,
  verification_status text not null default 'PENDING' check (verification_status in ('PENDING','VERIFIED','SUSPENDED','REJECTED')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.organization_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references auth.users(id) on delete cascade,
  legal_name text not null,
  public_name text not null,
  city text not null,
  registration_reference text not null,
  attestation text not null,
  review_status text not null default 'PENDING' check (review_status in ('PENDING','UNDER_REVIEW','VERIFIED','REJECTED')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);

create table if not exists public.coordinator_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.pilot_organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('COORDINATOR','PARTNER_ADMIN')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE','SUSPENDED','REVOKED')),
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table if not exists public.request_consents (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  consent_version text not null,
  accepted_at timestamptz not null default now(),
  user_agent text,
  created_at timestamptz not null default now()
);

-- These records are written only by the protected partner operations service.
-- A browser coordinator may review a request, but cannot self-certify a donor.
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

alter table public.blood_requests
  add column if not exists partner_organization_id uuid references public.pilot_organizations(id) on delete restrict,
  add column if not exists consent_id uuid references public.request_consents(id) on delete restrict,
  add column if not exists reviewed_at timestamptz,
  add column if not exists matched_at timestamptz,
  add column if not exists confirmed_at timestamptz,
  add column if not exists fulfilled_at timestamptz,
  add column if not exists cancelled_at timestamptz,
  add column if not exists escalation_owner text;

alter table public.blood_requests drop constraint if exists blood_requests_status_check;
alter table public.blood_requests add constraint blood_requests_status_check
  check (status in ('DRAFT','REVIEWED','MATCHED','CONFIRMED','FULFILLED','CANCELLED','OPEN'));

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

create index if not exists blood_requests_partner_queue_idx on public.blood_requests (partner_organization_id, status, created_at desc);
create index if not exists request_audit_log_request_idx on public.request_audit_log (blood_request_id, occurred_at desc);
create index if not exists coordinator_memberships_active_idx on public.coordinator_memberships (user_id, organization_id) where status = 'ACTIVE';
create index if not exists donor_eligibility_reviews_lookup_idx on public.donor_eligibility_reviews (organization_id, donor_id, status);

alter table public.pilot_organizations enable row level security;
alter table public.organization_applications enable row level security;
alter table public.coordinator_memberships enable row level security;
alter table public.request_consents enable row level security;
alter table public.donor_eligibility_reviews enable row level security;
alter table public.contact_releases enable row level security;
alter table public.match_approvals enable row level security;
alter table public.request_audit_log enable row level security;

revoke all on public.pilot_organizations, public.organization_applications, public.coordinator_memberships, public.request_consents, public.donor_eligibility_reviews, public.contact_releases, public.match_approvals, public.request_audit_log from anon, authenticated;
grant select on public.pilot_organizations to authenticated;
grant select, insert on public.organization_applications to authenticated;
grant select on public.coordinator_memberships to authenticated;
grant select, insert on public.request_consents to authenticated;
grant select on public.contact_releases, public.request_audit_log to authenticated;

create policy pilot_organizations_read_verified on public.pilot_organizations for select to authenticated using (verification_status = 'VERIFIED');
create policy organization_applications_read_own on public.organization_applications for select to authenticated using ((select auth.uid()) = applicant_id);
create policy organization_applications_create_own on public.organization_applications for insert to authenticated with check ((select auth.uid()) = applicant_id and review_status = 'PENDING');
create policy coordinator_memberships_read_own on public.coordinator_memberships for select to authenticated using ((select auth.uid()) = user_id);
create policy request_consents_read_own on public.request_consents for select to authenticated using ((select auth.uid()) = requester_id);
create policy request_consents_create_own on public.request_consents for insert to authenticated with check ((select auth.uid()) = requester_id and consent_version = 'pilot-v1');
create policy contact_releases_read_participants on public.contact_releases for select to authenticated using ((select auth.uid()) = requester_id or (select auth.uid()) = donor_id);
create policy audit_log_read_requester_or_coordinator on public.request_audit_log for select to authenticated using (
  exists (select 1 from public.blood_requests request where request.id = blood_request_id and request.requester_id = (select auth.uid()))
  or exists (select 1 from public.coordinator_memberships membership where membership.organization_id = request_audit_log.organization_id and membership.user_id = (select auth.uid()) and membership.status = 'ACTIVE')
);

drop policy if exists blood_requests_read_participants on public.blood_requests;
drop policy if exists blood_requests_create_self on public.blood_requests;
drop policy if exists blood_requests_update_participants on public.blood_requests;
revoke insert, update on public.blood_requests from authenticated;
grant insert (requester_id, partner_organization_id, consent_id, patient_name, blood_group, units, hospital_name, hospital_address, city, state, country, emergency_level, additional_notes, status, created_at, updated_at) on public.blood_requests to authenticated;
grant update (status, assigned_donor_id, reviewed_at, matched_at, confirmed_at, fulfilled_at, cancelled_at, escalation_owner, updated_at) on public.blood_requests to authenticated;
create policy blood_requests_read_requester_or_coordinator on public.blood_requests for select to authenticated using (
  requester_id = (select auth.uid()) or exists (select 1 from public.coordinator_memberships membership where membership.organization_id = blood_requests.partner_organization_id and membership.user_id = (select auth.uid()) and membership.status = 'ACTIVE')
);
create policy blood_requests_create_draft_with_consent on public.blood_requests for insert to authenticated with check (
  requester_id = (select auth.uid()) and status = 'DRAFT'
  and exists (select 1 from public.pilot_organizations organization where organization.id = partner_organization_id and organization.verification_status = 'VERIFIED')
  and exists (select 1 from public.request_consents consent where consent.id = consent_id and consent.requester_id = (select auth.uid()) and consent.consent_version = 'pilot-v1')
);
create policy blood_requests_update_active_coordinator on public.blood_requests for update to authenticated using (
  exists (select 1 from public.coordinator_memberships membership where membership.organization_id = blood_requests.partner_organization_id and membership.user_id = (select auth.uid()) and membership.status = 'ACTIVE')
) with check (
  exists (select 1 from public.coordinator_memberships membership where membership.organization_id = blood_requests.partner_organization_id and membership.user_id = (select auth.uid()) and membership.status = 'ACTIVE')
);

revoke insert, update, delete on public.donation_requests from authenticated;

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
  if old.status = 'DRAFT' and new.status not in ('REVIEWED','CANCELLED') then raise exception 'Invalid DRAFT transition'; end if;
  if old.status = 'REVIEWED' and new.status not in ('MATCHED','CANCELLED') then raise exception 'Invalid REVIEWED transition'; end if;
  if old.status = 'MATCHED' and new.status not in ('CONFIRMED','CANCELLED') then raise exception 'Invalid MATCHED transition'; end if;
  if old.status = 'CONFIRMED' and new.status not in ('FULFILLED','CANCELLED') then raise exception 'Invalid CONFIRMED transition'; end if;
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

create or replace function public.audit_blood_request_change() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.request_audit_log (blood_request_id, organization_id, actor_id, event_type, from_status, to_status, metadata)
  values (new.id, new.partner_organization_id, auth.uid(), case when tg_op = 'INSERT' then 'REQUEST_CREATED' else 'STATUS_CHANGED' end, case when tg_op = 'INSERT' then null else old.status end, new.status, jsonb_build_object('assigned_donor_changed', case when tg_op = 'INSERT' then false else old.assigned_donor_id is distinct from new.assigned_donor_id end));
  return new;
end;
$$;

revoke all on function public.enforce_blood_request_transition() from public, anon, authenticated;
revoke all on function public.audit_blood_request_change() from public, anon, authenticated;
drop trigger if exists blood_request_transition_guard on public.blood_requests;
create trigger blood_request_transition_guard before insert or update on public.blood_requests for each row execute function public.enforce_blood_request_transition();
drop trigger if exists blood_request_audit on public.blood_requests;
create trigger blood_request_audit after insert or update on public.blood_requests for each row execute function public.audit_blood_request_change();
