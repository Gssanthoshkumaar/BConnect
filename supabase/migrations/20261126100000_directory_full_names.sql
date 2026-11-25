-- Donor directory shows the full name (2026-11-26, owner's request).
--
-- Migrations 10 and 11 showed the first name and last-name initial
-- ("Kumar S."). The owner wants the full name as the person typed it
-- ("Kumar Selvam"). Every run of whitespace, including tabs and Unicode
-- spaces, still becomes one plain space, and a blank name keeps the
-- "Donor 1a2b3c4d" label. Contact details, birth dates and donation
-- dates stay out of the directory as before.
-- Safe to re-run.

create or replace function public.directory_display_name(p_full_name text, p_id uuid)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when clean = '' then 'Donor ' || left(p_id::text, 8)
    else btrim(left(clean, 60))
  end
  from (
    select btrim(regexp_replace(coalesce(p_full_name, ''),
        '[\s\u0085\u00a0\u1680\u180e\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+', ' ', 'g')) as clean
  ) normalised;
$$;

revoke all on function public.directory_display_name(text, uuid) from public, anon;

-- Existing entries get the full name.
update public.donor_directory d
set display_name = public.directory_display_name(p.full_name, p.id)
from public.profiles p
where p.id = d.user_id
  and d.display_name is distinct from public.directory_display_name(p.full_name, p.id);
