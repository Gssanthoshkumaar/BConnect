-- A profile must be complete before its owner can use the donor features
-- (2026-11-26, owner's request).
--
-- Accounts made with Google start with only a name and an email. The website
-- sends them to "Complete your profile" first, but the database is what
-- enforces access, so it now refuses the same things until the profile holds
-- a valid blood group, a phone number, a date of birth and a city:
--   * reading the donor directory (a restrictive policy), and
--   * every person-to-person action: send, answer, cancel, contacts, chat,
--     block and report (all go through p2p_caller()).
-- Settings (data download and account deletion) stay available.
-- Safe to re-run.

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
      and nullif(btrim(coalesce(p.phone_number, '')), '') is not null
      and nullif(btrim(coalesce(p.date_of_birth, '')), '') is not null
      and nullif(btrim(coalesce(p.city, '')), '') is not null
  );
$$;

revoke all on function public.profile_is_complete() from public, anon;
grant execute on function public.profile_is_complete() to authenticated;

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
  if not public.profile_is_complete() then
    raise exception 'Complete your profile first' using errcode = '42501';
  end if;
  return uid;
end;
$$;

revoke all on function public.p2p_caller() from public, anon, authenticated;

-- Restrictive: combined with AND, so it narrows the existing read policy.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'donor_directory' and policyname = 'donor_directory_require_complete_profile'
  ) then
    create policy donor_directory_require_complete_profile on public.donor_directory
      as restrictive for select to authenticated
      using (public.profile_is_complete());
  end if;
end;
$$;
