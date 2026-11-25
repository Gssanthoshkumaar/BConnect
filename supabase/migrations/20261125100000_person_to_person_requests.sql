-- Person-to-person blood requests (2026-11-25).
--
-- The owner replaced hospital approval with direct requests: a member asks a
-- listed donor for help; the donor accepts or declines. After acceptance both
-- see each other's contact details and can chat. Hospital tables stay in place,
-- unused, so nothing is lost.
--
--   * donation_requests (the earlier direct model) is reused: city, deadline,
--     name snapshots, response time and an idempotency key are added.
--   * Everything a browser can change goes through SECURITY DEFINER functions
--     with validation, rate limits, block checks and the two-step rule:
--     send_donation_request, respond_to_donation_request,
--     cancel_donation_request, get_donation_contacts, send_donation_message,
--     set_user_block, report_user.
--   * Contact details are never in a list: get_donation_contacts returns the
--     OTHER person's phone, email and (only if they allow it) address, and only
--     for an accepted request.
--   * donation_messages holds the chat; user_blocks and abuse_reports support
--     blocking and reporting. Alerts get a kind and the person they are about.
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------

alter table public.profiles add column if not exists share_address boolean not null default false;

alter table public.donation_requests add column if not exists city text;
alter table public.donation_requests add column if not exists needed_by timestamptz;
alter table public.donation_requests add column if not exists responded_at timestamptz;
alter table public.donation_requests add column if not exists requester_name text;
alter table public.donation_requests add column if not exists donor_name text;
alter table public.donation_requests add column if not exists idempotency_key uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'donation_requests_field_limits') then
    alter table public.donation_requests add constraint donation_requests_field_limits check (
      (safe_message is null or char_length(safe_message) <= 500)
      and (hospital_name is null or char_length(btrim(hospital_name)) between 2 and 160)
      and (city is null or char_length(btrim(city)) between 2 and 80)
      and (requester_name is null or char_length(requester_name) <= 120)
      and (donor_name is null or char_length(donor_name) <= 120)
    ) not valid;
  end if;
end;
$$;

create unique index if not exists donation_requests_idempotency_idx
  on public.donation_requests (requester_id, idempotency_key) where idempotency_key is not null;

alter table public.notifications add column if not exists kind text not null default 'GENERAL';
alter table public.notifications add column if not exists actor_id uuid references public.profiles(id) on delete set null;
alter table public.notifications add column if not exists donation_request_id uuid references public.donation_requests(id) on delete cascade;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'notifications_kind_valid') then
    alter table public.notifications add constraint notifications_kind_valid
      check (kind in ('GENERAL', 'REQUEST', 'ACCEPTED', 'DECLINED', 'MESSAGE'));
  end if;
end;
$$;

create index if not exists notifications_actor_idx on public.notifications (actor_id);
create index if not exists notifications_donation_request_idx on public.notifications (donation_request_id);

-- ---------------------------------------------------------------------------
-- New tables
-- ---------------------------------------------------------------------------

-- Chat between the two people of an accepted request.
create table if not exists public.donation_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.donation_requests(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists donation_messages_request_idx on public.donation_messages (request_id, created_at);
create index if not exists donation_messages_sender_idx on public.donation_messages (sender_id);

-- People a member has blocked: no requests or messages either way.
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);

-- Reports of misuse (harassment, payment offers, fake requests), reviewed by the owner.
create table if not exists public.abuse_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  -- Kept if the reported person deletes their account, so reports cannot be erased.
  reported_id uuid references public.profiles(id) on delete set null,
  request_id uuid references public.donation_requests(id) on delete set null,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  created_at timestamptz not null default now(),
  check (reporter_id <> reported_id)
);
create index if not exists abuse_reports_reporter_idx on public.abuse_reports (reporter_id);
create index if not exists abuse_reports_reported_idx on public.abuse_reports (reported_id);
create index if not exists abuse_reports_request_idx on public.abuse_reports (request_id);

alter table public.donation_messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.abuse_reports enable row level security;

-- ---------------------------------------------------------------------------
-- Grants: read only; every change goes through the functions below
-- ---------------------------------------------------------------------------

revoke all on public.donation_messages, public.user_blocks, public.abuse_reports from anon, authenticated;
grant select on public.donation_messages to authenticated;
grant select on public.user_blocks to authenticated;
grant select on public.abuse_reports to authenticated;
revoke insert, update, delete on public.donation_requests from authenticated;

grant select (share_address) on public.profiles to authenticated;
grant insert (share_address) on public.profiles to authenticated;
grant update (share_address) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- Policies (created or altered in place, never dropped)
-- ---------------------------------------------------------------------------

do $$
declare
  spec record;
begin
  for spec in
    select * from (values
      ('donation_messages', 'donation_messages_read_participants',
       'exists (select 1 from public.donation_requests r where r.id = request_id and (select auth.uid()) in (r.requester_id, r.donor_id))'),
      ('user_blocks', 'user_blocks_read_own', '(select auth.uid()) = blocker_id'),
      ('abuse_reports', 'abuse_reports_read_own', '(select auth.uid()) = reporter_id')
    ) as v(tbl, name, using_expr)
  loop
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = spec.tbl and policyname = spec.name) then
      execute format('alter policy %I on public.%I to authenticated using (%s)', spec.name, spec.tbl, spec.using_expr);
    else
      execute format('create policy %I on public.%I as permissive for select to authenticated using (%s)', spec.name, spec.tbl, spec.using_expr);
    end if;
  end loop;

  -- Accounts with two-step verification: nothing from a password-only session.
  for spec in select * from (values ('donation_messages'), ('user_blocks'), ('abuse_reports')) as v(tbl) loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = spec.tbl and policyname = spec.tbl || '_require_mfa') then
      execute format('create policy %I on public.%I as restrictive for all to authenticated using (public.session_meets_mfa()) with check (public.session_meets_mfa())', spec.tbl || '_require_mfa', spec.tbl);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers (not callable from the browser)
-- ---------------------------------------------------------------------------

create or replace function public.p2p_is_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create or replace function public.p2p_notify(
  p_user uuid, p_kind text, p_title text, p_body text, p_actor uuid, p_request uuid
) returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.notifications (user_id, title, body, kind, actor_id, donation_request_id, severity)
  values (p_user, p_title, left(p_body, 280), p_kind, p_actor, p_request, case when p_kind = 'REQUEST' then 'HIGH' else 'NORMAL' end);
$$;

-- Every browser call: signed in, and the two-step code entered if the account has it.
create or replace function public.p2p_caller()
returns uuid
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
  return uid;
end;
$$;

revoke all on function public.p2p_is_blocked(uuid, uuid) from public, anon, authenticated;
revoke all on function public.p2p_notify(uuid, text, text, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.p2p_caller() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------------

create or replace function public.send_donation_request(
  p_donor_id uuid,
  p_blood_group text,
  p_units integer,
  p_hospital_name text,
  p_city text,
  p_needed_by timestamptz,
  p_message text default null,
  p_idempotency_key uuid default null
) returns public.donation_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := public.p2p_caller();
  existing public.donation_requests;
  created public.donation_requests;
  caller_name text;
  donor_label text;
begin
  if p_idempotency_key is not null then
    select * into existing from public.donation_requests
    where requester_id = caller and idempotency_key = p_idempotency_key;
    if found then
      return existing;
    end if;
  end if;

  select coalesce(nullif(split_part(btrim(full_name), ' ', 1), ''), 'A B Connect member') into caller_name
  from public.profiles where id = caller;
  if not found then
    raise exception 'Complete your profile before sending a request' using errcode = '22023';
  end if;
  if p_donor_id is null or p_donor_id = caller then
    raise exception 'Choose another donor' using errcode = '22023';
  end if;
  select display_name into donor_label from public.donor_directory
  where user_id = p_donor_id and availability = 'Available';
  if not found then
    raise exception 'This donor is not available right now. Try another donor.' using errcode = '22023';
  end if;
  if public.p2p_is_blocked(caller, p_donor_id) then
    raise exception 'You cannot send a request to this person' using errcode = '22023';
  end if;
  if not public.is_valid_blood_group(p_blood_group) then
    raise exception 'Choose a valid blood group' using errcode = '22023';
  end if;
  if p_units is null or p_units not between 1 and 10 then
    raise exception 'Units must be between 1 and 10' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_hospital_name, ''))) not between 2 and 160 then
    raise exception 'Enter the hospital or blood bank where the donation will happen' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_city, ''))) not between 2 and 80 then
    raise exception 'Enter the city' using errcode = '22023';
  end if;
  if p_needed_by is null or p_needed_by <= now() or p_needed_by > now() + interval '30 days' then
    raise exception 'Choose a time in the next 30 days' using errcode = '22023';
  end if;
  if p_message is not null and char_length(p_message) > 500 then
    raise exception 'Keep the message under 500 characters' using errcode = '22023';
  end if;

  -- Serialise this member's requests so parallel calls cannot pass the limits.
  perform pg_advisory_xact_lock(hashtext('bconnect:donation-request'), hashtext(caller::text));
  if exists (
    select 1 from public.donation_requests
    where requester_id = caller and donor_id = p_donor_id and status in ('PENDING', 'ACCEPTED')
  ) then
    raise exception 'You already have an open request with this donor' using errcode = '22023';
  end if;
  if (select count(*) from public.donation_requests where requester_id = caller and status = 'PENDING') >= 3 then
    raise exception 'Too many requests are waiting for an answer. Wait for a reply or cancel one.' using errcode = '54000';
  end if;
  if (select count(*) from public.donation_requests where requester_id = caller and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Too many requests today. Try again tomorrow, or contact a blood bank directly.' using errcode = '54000';
  end if;

  insert into public.donation_requests (
    requester_id, donor_id, blood_group, units, hospital_name, city, needed_by,
    safe_message, status, requester_name, donor_name, idempotency_key
  ) values (
    caller, p_donor_id, p_blood_group, p_units, btrim(p_hospital_name), btrim(p_city), p_needed_by,
    nullif(btrim(coalesce(p_message, '')), ''), 'PENDING', caller_name, donor_label, p_idempotency_key
  ) returning * into created;

  perform public.p2p_notify(p_donor_id, 'REQUEST', caller_name || ' needs ' || p_blood_group || ' blood',
    p_units || ' unit(s) at ' || btrim(p_hospital_name) || ', ' || btrim(p_city) || '. Open to accept or decline.',
    caller, created.id);
  return created;
end;
$$;

create or replace function public.respond_to_donation_request(p_request_id uuid, p_accept boolean)
returns public.donation_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := public.p2p_caller();
  target public.donation_requests;
begin
  select * into target from public.donation_requests where id = p_request_id for update;
  if not found or target.donor_id <> caller then
    raise exception 'Request not found' using errcode = '22023';
  end if;
  if target.status <> 'PENDING' then
    raise exception 'This request has already been answered' using errcode = '22023';
  end if;

  update public.donation_requests
  set status = case when p_accept then 'ACCEPTED' else 'DECLINED' end,
      responded_at = now(), updated_at = now()
  where id = p_request_id
  returning * into target;

  if p_accept then
    perform public.p2p_notify(target.requester_id, 'ACCEPTED', coalesce(target.donor_name, 'A donor') || ' accepted your request',
      'You can now see their contact details and chat. Meet at the blood bank.', caller, target.id);
  else
    perform public.p2p_notify(target.requester_id, 'DECLINED', coalesce(target.donor_name, 'A donor') || ' cannot help right now',
      'Please try another donor.', caller, target.id);
  end if;
  return target;
end;
$$;

create or replace function public.cancel_donation_request(p_request_id uuid)
returns public.donation_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := public.p2p_caller();
  target public.donation_requests;
begin
  select * into target from public.donation_requests where id = p_request_id for update;
  if not found or caller not in (target.requester_id, target.donor_id) then
    raise exception 'Request not found' using errcode = '22023';
  end if;
  if target.status not in ('PENDING', 'ACCEPTED') then
    raise exception 'This request is already closed' using errcode = '22023';
  end if;

  update public.donation_requests set status = 'CANCELLED', updated_at = now()
  where id = p_request_id returning * into target;

  perform public.p2p_notify(
    case when caller = target.requester_id then target.donor_id else target.requester_id end,
    'GENERAL', 'A blood request was closed',
    'The request for ' || target.blood_group || ' blood is no longer active.', caller, target.id);
  return target;
end;
$$;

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
  other := case when caller = target.requester_id then target.donor_id else target.requester_id end;
  if public.p2p_is_blocked(caller, other) then
    raise exception 'Contact details are not available' using errcode = '22023';
  end if;
  return query
    select p.id, p.full_name, p.phone_number,
      case when p.email like '%@no-email.invalid' then null else p.email end,
      p.city,
      case when p.share_address then p.address_line1 else null end
    from public.profiles p where p.id = other;
end;
$$;

-- ---------------------------------------------------------------------------
-- Messages, blocks and reports
-- ---------------------------------------------------------------------------

create or replace function public.send_donation_message(p_request_id uuid, p_body text)
returns public.donation_messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := public.p2p_caller();
  target public.donation_requests;
  other uuid;
  created public.donation_messages;
  sender_label text;
begin
  select * into target from public.donation_requests where id = p_request_id;
  if not found or caller not in (target.requester_id, target.donor_id) then
    raise exception 'Conversation not found' using errcode = '22023';
  end if;
  if target.status <> 'ACCEPTED' then
    raise exception 'You can chat only after the donor accepts' using errcode = '22023';
  end if;
  other := case when caller = target.requester_id then target.donor_id else target.requester_id end;
  if public.p2p_is_blocked(caller, other) then
    raise exception 'You cannot message this person' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 1000 then
    raise exception 'Write a message of up to 1000 characters' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('bconnect:donation-message'), hashtext(caller::text));
  if (select count(*) from public.donation_messages where sender_id = caller and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You are sending messages too quickly. Wait a moment.' using errcode = '54000';
  end if;

  insert into public.donation_messages (request_id, sender_id, body)
  values (p_request_id, caller, btrim(p_body)) returning * into created;

  sender_label := case when caller = target.requester_id
    then coalesce(target.requester_name, 'A B Connect member')
    else coalesce(target.donor_name, 'A donor') end;
  perform public.p2p_notify(other, 'MESSAGE', sender_label, created.body, caller, target.id);
  return created;
end;
$$;

create or replace function public.set_user_block(p_user_id uuid, p_block boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := public.p2p_caller();
begin
  if p_user_id is null or p_user_id = caller then
    raise exception 'Choose another person' using errcode = '22023';
  end if;
  if p_block then
    insert into public.user_blocks (blocker_id, blocked_id) values (caller, p_user_id) on conflict do nothing;
    -- Blocking ends any open request between the two.
    update public.donation_requests set status = 'CANCELLED', updated_at = now()
    where status in ('PENDING', 'ACCEPTED')
      and ((requester_id = caller and donor_id = p_user_id) or (requester_id = p_user_id and donor_id = caller));
  else
    delete from public.user_blocks where blocker_id = caller and blocked_id = p_user_id;
  end if;
end;
$$;

create or replace function public.report_user(p_user_id uuid, p_request_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := public.p2p_caller();
begin
  if p_user_id is null or p_user_id = caller then
    raise exception 'Choose another person' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.donation_requests
    where (requester_id = caller and donor_id = p_user_id) or (requester_id = p_user_id and donor_id = caller)
  ) then
    raise exception 'You can report only people you have been in contact with' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 500 then
    raise exception 'Describe the problem in a few words' using errcode = '22023';
  end if;
  if (select count(*) from public.abuse_reports where reporter_id = caller and created_at > now() - interval '24 hours') >= 10 then
    raise exception 'Too many reports today' using errcode = '54000';
  end if;
  insert into public.abuse_reports (reporter_id, reported_id, request_id, reason)
  values (caller, p_user_id, p_request_id, btrim(p_reason));
end;
$$;

revoke all on function public.send_donation_request(uuid, text, integer, text, text, timestamptz, text, uuid) from public, anon;
revoke all on function public.respond_to_donation_request(uuid, boolean) from public, anon;
revoke all on function public.cancel_donation_request(uuid) from public, anon;
revoke all on function public.get_donation_contacts(uuid) from public, anon;
revoke all on function public.send_donation_message(uuid, text) from public, anon;
revoke all on function public.set_user_block(uuid, boolean) from public, anon;
revoke all on function public.report_user(uuid, uuid, text) from public, anon;
grant execute on function public.send_donation_request(uuid, text, integer, text, text, timestamptz, text, uuid) to authenticated;
grant execute on function public.respond_to_donation_request(uuid, boolean) to authenticated;
grant execute on function public.cancel_donation_request(uuid) to authenticated;
grant execute on function public.get_donation_contacts(uuid) to authenticated;
grant execute on function public.send_donation_message(uuid, text) to authenticated;
grant execute on function public.set_user_block(uuid, boolean) to authenticated;
grant execute on function public.report_user(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Data export includes requests, messages, blocks and reports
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
    'format', 'b-connect-export-v2',
    'profile', (select to_jsonb(p) - 'is_admin' from public.profiles p where p.id = uid),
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

-- ---------------------------------------------------------------------------
-- Account deletion also waits for open person-to-person requests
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
  if exists (
    select 1 from public.donation_requests
    where (requester_id = uid or donor_id = uid) and status in ('PENDING', 'ACCEPTED')
  ) then
    raise exception 'Close any blood request that is still waiting or accepted first, then delete your account.';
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
