-- Fixes from the security review of the person-to-person migration (2026-11-25).
--
--   * send_donation_request: a member who was blocked now gets the same answer
--     as for an unlisted donor, so a block cannot be detected. The member who
--     did the blocking is told how to undo it.
--   * report_user: a report may name only a request between the reporter and
--     the reported person.
--   * get_donation_contacts / send_donation_message: contact details and chat
--     close 7 days after the time the blood was needed, so an accepted request
--     does not expose a phone number and email forever.
-- Safe to re-run.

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
  -- Someone who was blocked must not be able to tell: they get the same answer
  -- as for an unlisted donor. The person who blocked gets a useful hint.
  if exists (select 1 from public.user_blocks where blocker_id = caller and blocked_id = p_donor_id) then
    raise exception 'You have blocked this person. Unblock them in Settings to send a request.' using errcode = '22023';
  end if;
  if exists (select 1 from public.user_blocks where blocker_id = p_donor_id and blocked_id = caller) then
    raise exception 'This donor is not available right now. Try another donor.' using errcode = '22023';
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
  -- A report may name only a request between these two people.
  if p_request_id is not null and not exists (
    select 1 from public.donation_requests
    where id = p_request_id
      and ((requester_id = caller and donor_id = p_user_id) or (requester_id = p_user_id and donor_id = caller))
  ) then
    raise exception 'That request is not between you and this person' using errcode = '22023';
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
revoke all on function public.report_user(uuid, uuid, text) from public, anon;
grant execute on function public.send_donation_request(uuid, text, integer, text, text, timestamptz, text, uuid) to authenticated;
grant execute on function public.report_user(uuid, uuid, text) to authenticated;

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
    select p.id, p.full_name, p.phone_number,
      case when p.email like '%@no-email.invalid' then null else p.email end,
      p.city,
      case when p.share_address then p.address_line1 else null end
    from public.profiles p where p.id = other;
end;
$$;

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
  -- Contact details and chat are for arranging one donation, not forever:
  -- they close 7 days after the time the blood was needed.
  if coalesce(target.needed_by, target.responded_at, target.created_at) + interval '7 days' < now() then
    raise exception 'This request has ended, so contact details and chat are closed' using errcode = '22023';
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

revoke all on function public.get_donation_contacts(uuid) from public, anon;
revoke all on function public.send_donation_message(uuid, text) from public, anon;
grant execute on function public.get_donation_contacts(uuid) to authenticated;
grant execute on function public.send_donation_message(uuid, text) to authenticated;
