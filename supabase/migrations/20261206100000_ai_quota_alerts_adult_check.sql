-- Shared limits for the server functions, and adults only (2026-12-06).
--
--   * ai_usage + consume_ai_quota(): the AI assistant's daily question limit.
--     The serverless functions run on many instances, so a limit kept in
--     memory does not hold; the database keeps one counter per member per
--     India day. Signed-in members may ask even before their profile is
--     complete, so this checks sign-in and two-step only.
--   * donation_requests.alerted_at + claim_emergency_alert(): at most one SMS
--     alert per member per hour, and only for their own request that is still
--     waiting and was made in the last 15 minutes.
--   * enforce_adult_date_of_birth(): the 18+ rule was only in the sign-up
--     form; the database now refuses a date of birth under 18 or over 100.
--     An empty date stays allowed (Google accounts start without one, and
--     profile_is_complete() already requires it for donor features).
-- Safe to re-run.

-- ---------------------------------------------------------------------------
-- AI assistant: one counter per member per day (India time)
-- ---------------------------------------------------------------------------

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  count integer not null default 0,
  primary key (user_id, day)
);

alter table public.ai_usage enable row level security;
-- No browser access at all: only consume_ai_quota() reads or writes it.
revoke all on public.ai_usage from anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ai_usage' and policyname = 'ai_usage_require_mfa') then
    create policy ai_usage_require_mfa on public.ai_usage
      as restrictive for all to authenticated
      using (public.session_meets_mfa()) with check (public.session_meets_mfa());
  end if;
end;
$$;

create or replace function public.consume_ai_quota(p_daily_limit integer default 60)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  day_limit integer := least(greatest(coalesce(p_daily_limit, 60), 1), 200);
  today date := (now() at time zone 'Asia/Kolkata')::date;
  used integer;
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.session_meets_mfa() then
    raise exception 'Enter your two-step verification code first' using errcode = '42501';
  end if;
  -- One statement, so parallel calls on other instances cannot both pass the limit.
  insert into public.ai_usage as counter (user_id, day, count)
  values (uid, today, 1)
  on conflict (user_id, day) do update
    set count = counter.count + 1
    where counter.count < day_limit
  returning counter.count into used;
  if used is null then
    return false;
  end if;
  -- Old counters are no longer needed.
  delete from public.ai_usage where user_id = uid and day < today - 7;
  return true;
end;
$$;

revoke all on function public.consume_ai_quota(integer) from public, anon;
grant execute on function public.consume_ai_quota(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Emergency SMS: one alert per member per hour
-- ---------------------------------------------------------------------------

alter table public.donation_requests add column if not exists alerted_at timestamptz;

create or replace function public.claim_emergency_alert(p_request_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller uuid := public.p2p_caller();
  target public.donation_requests;
begin
  -- Serialise this member's claims so two parallel calls cannot both succeed.
  perform pg_advisory_xact_lock(hashtext('bconnect:emergency-alert'), hashtext(caller::text));
  select * into target from public.donation_requests where id = p_request_id for update;
  if not found
     or target.requester_id <> caller
     or target.status <> 'PENDING'
     or target.alerted_at is not null
     or target.created_at < now() - interval '15 minutes' then
    return false;
  end if;
  if exists (
    select 1 from public.donation_requests
    where requester_id = caller and alerted_at > now() - interval '60 minutes'
  ) then
    return false;
  end if;
  update public.donation_requests set alerted_at = now() where id = p_request_id;
  return true;
end;
$$;

revoke all on function public.claim_emergency_alert(uuid) from public, anon;
grant execute on function public.claim_emergency_alert(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Adults only: date of birth between 18 and 100 years ago (India time)
-- ---------------------------------------------------------------------------

create or replace function public.enforce_adult_date_of_birth()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  dob_text text := btrim(coalesce(new.date_of_birth, ''));
  born date;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  years integer;
begin
  if dob_text = '' then
    return new;
  end if;
  -- A profile saved again with the date it already had is not re-checked, so
  -- an older value cannot stop its owner from editing other fields.
  if tg_op = 'UPDATE' and new.date_of_birth is not distinct from old.date_of_birth then
    return new;
  end if;
  if dob_text !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Enter a valid date of birth.' using errcode = '23514';
  end if;
  begin
    born := dob_text::date;
  exception when others then
    raise exception 'Enter a valid date of birth.' using errcode = '23514';
  end;
  if born > today then
    raise exception 'Enter a valid date of birth.' using errcode = '23514';
  end if;
  years := extract(year from age(today, born))::integer;
  if years < 18 then
    raise exception 'Donors must be at least 18 years old.' using errcode = '23514';
  end if;
  if years > 100 then
    raise exception 'Enter a valid date of birth.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_adult_date_of_birth() from public, anon, authenticated;

create or replace trigger profiles_enforce_adult_date_of_birth
before insert or update of date_of_birth on public.profiles
for each row execute function public.enforce_adult_date_of_birth();
