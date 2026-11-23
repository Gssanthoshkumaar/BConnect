-- Enforce the donor-directory opt-in in the database, not only in the UI.
-- The projection keeps a row for every donor with a confirmed blood group, and
-- the previous policy let any signed-in user read all of them, including
-- donors who had set themselves to "Unavailable" (found by the signed-in
-- smoke test). Other members may now see only donors who are available;
-- everyone can still see their own entry.

drop policy if exists donor_directory_read_authenticated on public.donor_directory;
drop policy if exists donor_directory_read_available on public.donor_directory;
create policy donor_directory_read_available on public.donor_directory
  for select to authenticated
  using (availability = 'Available' or user_id = (select auth.uid()));
