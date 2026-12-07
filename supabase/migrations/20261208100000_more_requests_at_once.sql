-- Migration 16: a member can ask many donors at once.
--   * send_donation_request allowed only 3 requests waiting for an answer and
--     5 a day, so asking a second or third donor for the same patient was
--     refused. A patient often needs several donors, so the limits are now
--     30 waiting and 50 in 24 hours: enough for any real need, still a ceiling
--     against someone flooding every donor in the directory.
--   * Everything else (listed donors only, no self, blocks, one open request
--     per donor, advisory lock, idempotency key, two-step check) is unchanged.
-- Safe to re-run. It only loosens limits, so it can be applied before or
-- after the web app that uses it is deployed.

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
  if (select count(*) from public.donation_requests where requester_id = caller and status = 'PENDING') >= 30 then
    raise exception 'Too many requests are waiting for an answer. Wait for a reply or cancel one.' using errcode = '54000';
  end if;
  if (select count(*) from public.donation_requests where requester_id = caller and created_at > now() - interval '24 hours') >= 50 then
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

revoke all on function public.send_donation_request(uuid, text, integer, text, text, timestamptz, text, uuid) from public, anon;
grant execute on function public.send_donation_request(uuid, text, integer, text, text, timestamptz, text, uuid) to authenticated;
