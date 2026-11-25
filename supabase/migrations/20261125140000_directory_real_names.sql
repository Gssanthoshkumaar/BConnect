-- Donor directory shows people's names (2026-11-25, owner's request).
--
-- Until now every listed donor appeared as "Donor 1a2b3c4d". The directory
-- now shows the first name and the initial of the last name ("Kumar S."),
-- enough to recognise a person without publishing their full name. A
-- profile without a name keeps the old label. The name updates when the
-- person edits it. Contact details stay out of the directory as before.
-- Safe to re-run.

create or replace function public.directory_display_name(p_full_name text, p_id uuid)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when nullif(btrim(coalesce(p_full_name, '')), '') is null then 'Donor ' || left(p_id::text, 8)
    when position(' ' in btrim(p_full_name)) = 0 then left(btrim(p_full_name), 40)
    else left(split_part(btrim(p_full_name), ' ', 1), 40) || ' '
      || upper(left(regexp_replace(btrim(p_full_name), '^.*\s', ''), 1)) || '.'
  end;
$$;

revoke all on function public.directory_display_name(text, uuid) from public, anon;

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
    public.directory_display_name(new.full_name, new.id),
    new.blood_group,
    nullif(btrim(new.city), ''),
    case when new.availability = 'Available' then 'Available' else 'Unavailable' end,
    coalesce(new.verified, false),
    greatest(coalesce(new.donation_count, 0), 0),
    null,
    now()
  )
  on conflict (user_id) do update set
    display_name = excluded.display_name,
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

-- Editing the name now refreshes the directory too.
create or replace trigger profiles_sync_donor_directory
after insert or update of full_name, blood_group, city, availability, verified, donation_count
on public.profiles
for each row execute function public.sync_donor_directory_from_profile();

-- Existing entries get the new label.
update public.donor_directory d
set display_name = public.directory_display_name(p.full_name, p.id)
from public.profiles p
where p.id = d.user_id
  and d.display_name is distinct from public.directory_display_name(p.full_name, p.id);
