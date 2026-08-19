-- B Connect production-security baseline.
-- Apply through `supabase db push`; do not run legacy root SQL setup files.
-- This migration deliberately leaves all privileged/coordinator writes to a
-- server-side service role or a future verified-coordinator workflow.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text,
  phone_number text,
  blood_group text default 'O+',
  date_of_birth text,
  last_donation_date text,
  country text default 'India',
  state text,
  city text,
  availability text default 'Available',
  donation_count integer default 0,
  points integer default 0,
  badges jsonb default '[]'::jsonb,
  is_admin boolean default false,
  verified boolean default false,
  avatar_url text,
  address_line1 text,
  additional_info text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.profiles add column if not exists address_line1 text;
alter table public.profiles add column if not exists additional_info text;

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
  emergency_level text not null default 'HIGH' check (emergency_level in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  contact_number text,
  additional_notes text,
  status text not null default 'OPEN' check (status in ('OPEN', 'MATCHED', 'FULFILLED', 'CANCELLED')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.blood_requests add column if not exists assigned_donor_id uuid references public.profiles(id) on delete set null;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  request_id uuid references public.blood_requests(id) on delete cascade,
  severity text not null default 'HIGH',
  status text not null default 'unread',
  created_at timestamptz default now()
);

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

-- A safe, deliberately minimal projection for donor discovery. Never add
-- direct contact details, dates of birth, email, home address, or health notes.
create table if not exists public.donor_directory (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  display_name text not null,
  blood_group text not null default 'O+',
  city text,
  availability text not null default 'Unavailable' check (availability in ('Available', 'Unavailable')),
  verified boolean not null default false,
  donation_count integer not null default 0 check (donation_count >= 0),
  last_donation_date date,
  updated_at timestamptz not null default now()
);

create index if not exists donor_directory_lookup_idx
  on public.donor_directory (blood_group, city, availability, verified);
create index if not exists blood_requests_participant_idx
  on public.blood_requests (requester_id, assigned_donor_id, created_at desc);

-- The project previously deployed the donation_requests model separately.
-- Creating it here makes the production schema reproducible from migrations.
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

create index if not exists donation_requests_participant_idx
  on public.donation_requests (requester_id, donor_id, created_at desc);

-- Pseudonymous projection sync. It intentionally does not copy full_name.
create or replace function public.sync_donor_directory_from_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.donor_directory (
    user_id, display_name, blood_group, city, availability, verified,
    donation_count, last_donation_date, updated_at
  ) values (
    new.id,
    'Donor ' || left(new.id::text, 8),
    coalesce(new.blood_group, 'O+'),
    nullif(btrim(new.city), ''),
    case when new.availability = 'Available' then 'Available' else 'Unavailable' end,
    coalesce(new.verified, false),
    greatest(coalesce(new.donation_count, 0), 0),
    case when new.last_donation_date ~ '^\\d{4}-\\d{2}-\\d{2}$' then new.last_donation_date::date else null end,
    now()
  )
  on conflict (user_id) do update set
    blood_group = excluded.blood_group,
    city = excluded.city,
    availability = excluded.availability,
    verified = excluded.verified,
    donation_count = excluded.donation_count,
    last_donation_date = excluded.last_donation_date,
    updated_at = excluded.updated_at;
  return new;
end;
$$;

revoke all on function public.sync_donor_directory_from_profile() from public, anon, authenticated;

drop trigger if exists profiles_sync_donor_directory on public.profiles;
create trigger profiles_sync_donor_directory
after insert or update of blood_group, city, availability, verified, donation_count, last_donation_date
on public.profiles
for each row execute function public.sync_donor_directory_from_profile();

insert into public.donor_directory (
  user_id, display_name, blood_group, city, availability, verified,
  donation_count, last_donation_date, updated_at
)
select
  id,
  'Donor ' || left(id::text, 8),
  coalesce(blood_group, 'O+'),
  nullif(btrim(city), ''),
  case when availability = 'Available' then 'Available' else 'Unavailable' end,
  coalesce(verified, false),
  greatest(coalesce(donation_count, 0), 0),
  case when last_donation_date ~ '^\\d{4}-\\d{2}-\\d{2}$' then last_donation_date::date else null end,
  now()
from public.profiles
on conflict (user_id) do update set
  blood_group = excluded.blood_group,
  city = excluded.city,
  availability = excluded.availability,
  verified = excluded.verified,
  donation_count = excluded.donation_count,
  last_donation_date = excluded.last_donation_date,
  updated_at = excluded.updated_at;

alter table public.profiles enable row level security;
alter table public.donor_directory enable row level security;
alter table public.blood_requests enable row level security;
alter table public.donation_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.donation_history enable row level security;

-- Remove all legacy permissive policies before defining the minimal model.
do $$
declare
  target text;
  policy_name text;
begin
  foreach target in array array['profiles', 'donor_directory', 'blood_requests', 'donation_requests', 'notifications', 'donation_history'] loop
    for policy_name in
      select policyname from pg_policies where schemaname = 'public' and tablename = target
    loop
      execute format('drop policy if exists %I on public.%I', policy_name, target);
    end loop;
  end loop;
end;
$$;

revoke all on table public.profiles, public.donor_directory, public.blood_requests,
  public.donation_requests, public.notifications, public.donation_history from anon, authenticated;

grant select (id, email, full_name, phone_number, blood_group, date_of_birth,
  last_donation_date, country, state, city, availability, donation_count, points,
  badges, verified, avatar_url, address_line1, additional_info, created_at, updated_at) on public.profiles to authenticated;
grant insert (id, email, full_name, phone_number, blood_group, date_of_birth,
  country, state, city, availability, avatar_url, address_line1, additional_info) on public.profiles to authenticated;
grant update (full_name, phone_number, blood_group, date_of_birth, country,
  state, city, availability, avatar_url, address_line1, additional_info) on public.profiles to authenticated;
grant select on public.donor_directory to authenticated;
grant select on public.blood_requests to authenticated;
grant insert (requester_id, patient_name, blood_group, units, hospital_name,
  hospital_address, city, state, country, emergency_level,
  additional_notes, status, created_at, updated_at) on public.blood_requests to authenticated;
grant update (status) on public.blood_requests to authenticated;
grant select on public.donation_requests to authenticated;
grant insert (requester_id, donor_id, blood_group, hospital_name, units,
  safe_message, status, created_at, updated_at) on public.donation_requests to authenticated;
grant update (status) on public.donation_requests to authenticated;
grant select on public.notifications to authenticated;
grant select on public.donation_history to authenticated;

create policy profiles_select_self on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert_self on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update_self on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy donor_directory_read_authenticated on public.donor_directory
  for select to authenticated using (true);

create policy blood_requests_read_participants on public.blood_requests
  for select to authenticated
  using ((select auth.uid()) = requester_id or (select auth.uid()) = assigned_donor_id);
create policy blood_requests_create_self on public.blood_requests
  for insert to authenticated with check ((select auth.uid()) = requester_id and status = 'OPEN');
create policy blood_requests_update_participants on public.blood_requests
  for update to authenticated
  using ((select auth.uid()) = requester_id or (select auth.uid()) = assigned_donor_id)
  with check ((select auth.uid()) = requester_id or (select auth.uid()) = assigned_donor_id);

create policy donation_requests_read_participants on public.donation_requests
  for select to authenticated
  using ((select auth.uid()) = requester_id or (select auth.uid()) = donor_id);
create policy donation_requests_create_self on public.donation_requests
  for insert to authenticated
  with check ((select auth.uid()) = requester_id and (select auth.uid()) <> donor_id and status = 'PENDING');
create policy donation_requests_update_donor_status on public.donation_requests
  for update to authenticated
  using ((select auth.uid()) = donor_id)
  with check ((select auth.uid()) = donor_id);

create policy notifications_read_self on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);
create policy donation_history_read_self on public.donation_history
  for select to authenticated using ((select auth.uid()) = donor_id);

-- Owners must recreate this trigger only after reviewing it. It never accepts
-- client controlled admin or verification flags.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, full_name, phone_number, blood_group, country, state, city)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone_number', ''),
    coalesce(new.raw_user_meta_data ->> 'blood_group', 'O+'),
    coalesce(new.raw_user_meta_data ->> 'country', 'India'),
    coalesce(new.raw_user_meta_data ->> 'state', ''),
    coalesce(new.raw_user_meta_data ->> 'city', '')
  ) on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
