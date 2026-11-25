-- Directory names: treat every kind of space the same (security review of
-- migration 10, 2026-11-25).
--
-- Migration 10 split a name on the plain space only. A name typed or pasted
-- with a tab, a no-break space or a full-width space ("Kumar<NBSP>Selvam")
-- counted as one word, so the directory showed the full name instead of
-- "Kumar S.". Other spacing gave broken labels ("Kumar ." or a blank).
-- Every run of whitespace, including Unicode spaces and invisible joiners,
-- now becomes a single space before the name is split into words.
-- Safe to re-run.

create or replace function public.directory_display_name(p_full_name text, p_id uuid)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when coalesce(w[1], '') = '' then 'Donor ' || left(p_id::text, 8)
    when cardinality(w) = 1 then left(w[1], 40)
    else left(w[1], 40) || ' ' || upper(left(w[cardinality(w)], 1)) || '.'
  end
  from (
    select regexp_split_to_array(
      btrim(regexp_replace(coalesce(p_full_name, ''),
        '[\s\u0085\u00a0\u1680\u180e\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+', ' ', 'g')),
      ' ') as w
  ) words;
$$;

revoke all on function public.directory_display_name(text, uuid) from public, anon;

-- Existing entries get the corrected label.
update public.donor_directory d
set display_name = public.directory_display_name(p.full_name, p.id)
from public.profiles p
where p.id = d.user_id
  and d.display_name is distinct from public.directory_display_name(p.full_name, p.id);
