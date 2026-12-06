-- B Connect signed-in smoke test for a live Supabase project.
-- Paste into the dashboard SQL editor and run. Everything happens inside one
-- transaction that ends in ROLLBACK, so no users, profiles, requests or
-- notifications are left behind. Each check writes PASS/FAIL into a
-- transaction-local setting; the final SELECT lists them.

begin;

-- Fixtures (as the database owner): three throwaway identities, one verified
-- partner and a coordinator membership.
insert into auth.users (id, email, aud, role, instance_id) values
  ('e2e00000-0000-4000-8000-000000000001', 'e2e-donor@bconnect.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('e2e00000-0000-4000-8000-000000000002', 'e2e-requester@bconnect.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('e2e00000-0000-4000-8000-000000000003', 'e2e-coordinator@bconnect.test', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
insert into public.pilot_organizations (id, legal_name, display_name, city, verification_status)
values ('e2e00000-0000-4000-8000-0000000000a1', 'E2E Test Hospital Trust', 'E2E Test Hospital', 'Chennai', 'VERIFIED');
insert into public.coordinator_memberships (organization_id, user_id, role)
values ('e2e00000-0000-4000-8000-0000000000a1', 'e2e00000-0000-4000-8000-000000000003', 'COORDINATOR');

-- aal2 = a session that passed two-step verification (required for coordinators).
create or replace function pg_temp.e2e_as(uid text, aal text default 'aal1') returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('request.jwt.claim.sub', uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
end $f$;

create or replace function pg_temp.e2e_check(name text, ok boolean, detail text default '') returns void language plpgsql as $f$
begin
  perform set_config('e2e.t_' || name, case when ok then 'PASS' else 'FAIL ' || coalesce(detail, '') end, true);
end $f$;

grant execute on function pg_temp.e2e_as(text, text), pg_temp.e2e_check(text, boolean, text) to authenticated;

do $$
declare
  donor constant uuid := 'e2e00000-0000-4000-8000-000000000001';
  requester constant uuid := 'e2e00000-0000-4000-8000-000000000002';
  org constant uuid := 'e2e00000-0000-4000-8000-0000000000a1';
  key constant uuid := 'e2e00000-0000-4000-8000-0000000000b1';
  req public.blood_requests;
  req2 public.blood_requests;
  p2p public.donation_requests;
  n integer;
  v text;
  quota_ok boolean;
  first_claim boolean;
  second_claim boolean;
begin
  -- Donor registers: profile with a spoofed email, opted in as available.
  perform pg_temp.e2e_as(donor::text);
  insert into public.profiles (id, email, full_name, blood_group, city, availability, phone_number, date_of_birth)
  values (donor, 'spoof@evil.test', 'E2E Donor', 'O-', 'Chennai', 'Available', '+919800000101', '1990-01-01');
  select email into v from public.profiles where id = donor;
  perform pg_temp.e2e_check('01_profile_email_bound', v = 'e2e-donor@bconnect.test', v);
  begin
    update public.profiles set blood_group = 'O++' where id = donor;
    perform pg_temp.e2e_check('02_invalid_blood_group_rejected', false, 'O++ accepted');
  exception when check_violation then
    perform pg_temp.e2e_check('02_invalid_blood_group_rejected', true);
  end;

  -- Requester registers and browses the directory.
  perform pg_temp.e2e_as(requester::text);
  insert into public.profiles (id, email, full_name, blood_group, city, availability, phone_number, date_of_birth)
  values (requester, 'e2e-requester@bconnect.test', 'E2E Requester', 'A+', 'Chennai', 'Unavailable', '+919800000102', '1991-02-02');
  select count(*) into n from public.donor_directory where user_id = donor and blood_group = 'O-' and availability = 'Available';
  perform pg_temp.e2e_check('03_directory_lists_opted_in_donor', n = 1, n::text);
  begin
    perform last_donation_date from public.donor_directory limit 1;
    perform pg_temp.e2e_check('05_directory_hides_donation_date', false, 'column readable');
  exception when insufficient_privilege then
    perform pg_temp.e2e_check('05_directory_hides_donation_date', true);
  end;
  select count(*) into n from public.profiles where id = donor;
  perform pg_temp.e2e_check('06_cannot_read_other_profile', n = 0, n::text);

  -- Requester creates an emergency request through the atomic RPC.
  select * into req from public.create_pilot_request(org, 'AK', 'O-', 2, 'E2E General Hospital', 'Chennai', now() + interval '1 day', 'HIGH', 'e2e note', 'e2e', key);
  perform pg_temp.e2e_check('07_request_created_as_draft', req.status = 'DRAFT' and req.required_by is not null and req.consent_id is not null, coalesce(req.status, 'null'));
  select * into req2 from public.create_pilot_request(org, 'AK', 'O-', 2, 'E2E General Hospital', 'Chennai', now() + interval '1 day', 'HIGH', 'e2e note', 'e2e', key);
  perform pg_temp.e2e_check('08_retry_is_idempotent', req2.id = req.id);
  begin
    insert into public.blood_requests (requester_id, blood_group, hospital_name, city, status) values (requester, 'O-', 'Direct Hospital', 'Chennai', 'DRAFT');
    perform pg_temp.e2e_check('09_direct_insert_blocked', false, 'insert allowed');
  exception when insufficient_privilege then
    perform pg_temp.e2e_check('09_direct_insert_blocked', true);
  end;
  select count(*) into n from public.blood_requests;
  perform pg_temp.e2e_check('10_requester_sees_own_request', n = 1, n::text);

  -- The donor cannot see someone else's request.
  perform pg_temp.e2e_as(donor::text);
  select count(*) into n from public.blood_requests;
  perform pg_temp.e2e_check('11_donor_cannot_see_request', n = 0, n::text);
  -- The requester opted out of the directory, so other members cannot see them.
  select count(*) into n from public.donor_directory where user_id = requester;
  perform pg_temp.e2e_check('04_directory_hides_unavailable', n = 0, n::text);

  -- A coordinator signed in with a password only sees nothing.
  perform pg_temp.e2e_as('e2e00000-0000-4000-8000-000000000003');
  select count(*) into n from public.blood_requests where id = req.id;
  perform pg_temp.e2e_check('25_coordinator_needs_two_step', n = 0, n::text);

  -- Coordinator (two-step verified) reviews it; matching stays blocked without protected approvals.
  perform pg_temp.e2e_as('e2e00000-0000-4000-8000-000000000003', 'aal2');
  select count(*) into n from public.blood_requests where id = req.id;
  perform pg_temp.e2e_check('12_coordinator_sees_queue', n = 1, n::text);
  -- The client sends a forged review time; the database clock must win.
  update public.blood_requests set status = 'REVIEWED', reviewed_at = '2000-01-01' where id = req.id;
  select status into v from public.blood_requests where id = req.id;
  perform pg_temp.e2e_check('13_coordinator_reviews', v = 'REVIEWED', v);
  select count(*) into n from public.blood_requests where id = req.id and reviewed_at > '2001-01-01';
  perform pg_temp.e2e_check('20_review_time_from_db_clock', n = 1, n::text);
  perform pg_temp.e2e_check('14_match_not_ready', public.coordinator_match_ready(req.id) = false);
  begin
    update public.blood_requests set status = 'MATCHED', assigned_donor_id = donor where id = req.id;
    perform pg_temp.e2e_check('15_match_needs_approval', false, 'matched without approval');
  exception when others then
    perform pg_temp.e2e_check('15_match_needs_approval', sqlerrm like '%approved match%', sqlerrm);
  end;

  -- A server workflow notifies the requester; they read and acknowledge it.
  execute 'reset role';
  insert into public.notifications (user_id, title, body, request_id) values (requester, 'Request reviewed', 'E2E test', req.id);
  perform pg_temp.e2e_as(requester::text);
  select count(*) into n from public.notifications where status = 'unread';
  perform pg_temp.e2e_check('16_requester_sees_notification', n = 1, n::text);
  update public.notifications set status = 'read' where user_id = requester;
  select count(*) into n from public.notifications where status = 'read';
  perform pg_temp.e2e_check('17_mark_notification_read', n = 1, n::text);
  begin
    insert into public.notifications (user_id, title, body) values (donor, 'Forged', 'x');
    perform pg_temp.e2e_check('18_cannot_forge_notification', false, 'insert allowed');
  exception when insufficient_privilege then
    perform pg_temp.e2e_check('18_cannot_forge_notification', true);
  end;
  perform pg_temp.e2e_as(donor::text);
  select count(*) into n from public.notifications;
  perform pg_temp.e2e_check('19_donor_cannot_see_others_notifications', n = 0, n::text);

  -- A partner-reviewed donor who edits their own blood group loses the badge.
  execute 'reset role';
  update public.profiles set verified = true where id = donor;
  perform pg_temp.e2e_as(donor::text);
  update public.profiles set blood_group = 'A-' where id = donor;
  execute 'reset role';
  select count(*) into n from public.donor_directory where user_id = donor and verified = false;
  perform pg_temp.e2e_check('21_self_edit_clears_verification', n = 1, n::text);

  -- Partner applicants cannot fill in review fields.
  perform pg_temp.e2e_as(requester::text);
  begin
    insert into public.organization_applications (applicant_id, legal_name, public_name, city, registration_reference, attestation, reviewed_by)
    values (requester, 'E2E Trust', 'E2E', 'Chennai', 'REG-E2E', 'I attest', 'e2e00000-0000-4000-8000-000000000003');
    perform pg_temp.e2e_check('22_applicant_cannot_set_review_fields', false, 'insert allowed');
  exception when insufficient_privilege then
    perform pg_temp.e2e_check('22_applicant_cannot_set_review_fields', true);
  end;

  -- An expired contact release is no longer readable.
  execute 'reset role';
  insert into public.contact_releases (blood_request_id, requester_id, donor_id, requester_phone, donor_phone, release_reason, approved_by, expires_at)
  values (req.id, requester, donor, '+910000000001', '+910000000002', 'e2e', 'e2e00000-0000-4000-8000-000000000003', now() - interval '1 minute');
  perform pg_temp.e2e_as(requester::text);
  select count(*) into n from public.contact_releases;
  perform pg_temp.e2e_check('23_expired_contact_release_hidden', n = 0, n::text);

  -- Privacy rights: export, refusal while a request is open, and erasure.
  perform pg_temp.e2e_as(requester::text);
  select public.export_my_data() ->> 'format' into v;
  perform pg_temp.e2e_check('26_export_my_data', v = 'b-connect-export-v2', v);
  begin
    perform public.delete_my_account();
    perform pg_temp.e2e_check('27_delete_refused_while_request_open', false, 'deleted');
  exception when others then
    perform pg_temp.e2e_check('27_delete_refused_while_request_open', sqlerrm like '%request in progress%', sqlerrm);
  end;
  -- Person-to-person: the requester asks the (listed) donor directly.
  execute 'reset role';
  update public.profiles set availability = 'Available', blood_group = 'O-', share_address = false where id = donor;
  perform pg_temp.e2e_as(requester::text);
  select * into p2p from public.send_donation_request(donor, 'O-', 1, 'E2E Blood Bank', 'Chennai', now() + interval '1 day', 'e2e', null);
  perform pg_temp.e2e_check('29_p2p_request_pending', p2p.status = 'PENDING', coalesce(p2p.status, 'null'));
  begin
    perform * from public.get_donation_contacts(p2p.id);
    perform pg_temp.e2e_check('30_p2p_no_contacts_before_accept', false, 'contacts shown');
  exception when others then
    perform pg_temp.e2e_check('30_p2p_no_contacts_before_accept', sqlerrm like '%after the donor accepts%', sqlerrm);
  end;
  -- Server limits: the AI quota counts a signed-in member's question, and the
  -- emergency SMS alert for a fresh waiting request can be claimed only once.
  quota_ok := public.consume_ai_quota(60);
  first_claim := public.claim_emergency_alert(p2p.id);
  second_claim := public.claim_emergency_alert(p2p.id);
  perform pg_temp.e2e_check('35_ai_quota_and_alert_claim', quota_ok and first_claim and not second_claim,
    format('quota %s, first claim %s, second claim %s', quota_ok, first_claim, second_claim));
  -- Adults only: the database refuses a date of birth under 18 (India time).
  begin
    update public.profiles
    set date_of_birth = to_char((now() at time zone 'Asia/Kolkata')::date - interval '16 years', 'YYYY-MM-DD')
    where id = requester;
    perform pg_temp.e2e_check('36_minor_dob_rejected', false, 'minor date of birth saved');
  exception when check_violation then
    perform pg_temp.e2e_check('36_minor_dob_rejected', sqlerrm like '%at least 18%', sqlerrm);
  end;
  perform pg_temp.e2e_as(donor::text);
  perform public.respond_to_donation_request(p2p.id, true);
  perform public.send_donation_message(p2p.id, 'e2e hello');
  perform pg_temp.e2e_as(requester::text);
  select count(*) into n from public.get_donation_contacts(p2p.id);
  select phone_number into v from public.get_donation_contacts(p2p.id);
  perform pg_temp.e2e_check('31_p2p_contacts_after_accept', n = 1 and v = '+919800000101', n::text || ' ' || coalesce(v, 'null'));
  select count(*) into n from public.donation_messages where request_id = p2p.id;
  perform pg_temp.e2e_check('32_p2p_chat_visible_to_participant', n = 1, n::text);
  -- Phone and address are stored encrypted; the owner reads them back decrypted.
  select phone_number into v from public.get_my_contact_details();
  execute 'reset role';
  select count(*) into n from public.profiles
  where id in (donor, requester) and phone_number is null and address_line1 is null and phone_enc is not null
    and position(convert_to('919800000', 'UTF8') in phone_enc) = 0;
  -- Supabase grants differ from a test database: prove the browser role can
  -- read neither the plain columns nor the ciphertext on this project.
  perform pg_temp.e2e_check('37_phone_stored_encrypted',
    n = 2 and v = '+919800000102'
      and not has_column_privilege('authenticated', 'public.profiles', 'phone_number', 'SELECT')
      and not has_column_privilege('authenticated', 'public.profiles', 'address_line1', 'SELECT')
      and not has_column_privilege('authenticated', 'public.profiles', 'phone_enc', 'SELECT')
      and not has_column_privilege('authenticated', 'public.profiles', 'address_enc', 'SELECT')
      and not has_column_privilege('anon', 'public.profiles', 'phone_enc', 'SELECT')
      and not has_column_privilege('authenticated', 'public.profiles', 'phone_enc', 'UPDATE')
      and not has_column_privilege('authenticated', 'public.profiles', 'address_enc', 'UPDATE')
      and not has_column_privilege('authenticated', 'public.profiles', 'phone_enc', 'INSERT')
      and not has_column_privilege('authenticated', 'public.profiles', 'address_enc', 'INSERT'),
    n::text || ' ' || coalesce(v, 'null'));
  perform pg_temp.e2e_as('e2e00000-0000-4000-8000-000000000003', 'aal2');
  select count(*) into n from public.donation_messages where request_id = p2p.id;
  perform pg_temp.e2e_check('33_p2p_chat_hidden_from_others', n = 0, n::text);
  -- An account without a complete profile (e.g. a new Google sign-up) can
  -- neither browse donors nor send a request.
  select count(*) into n from public.donor_directory;
  begin
    perform public.send_donation_request(donor, 'O-', 1, 'E2E Blood Bank', 'Chennai', now() + interval '1 day', 'e2e', null);
    perform pg_temp.e2e_check('34_incomplete_profile_blocked', false, 'request sent');
  exception when others then
    perform pg_temp.e2e_check('34_incomplete_profile_blocked', n = 0 and sqlerrm like '%Complete your profile first%', n::text || ' ' || sqlerrm);
  end;

  perform pg_temp.e2e_as(donor::text);
  perform public.cancel_donation_request(p2p.id);
  perform public.delete_my_account();
  execute 'reset role';
  select count(*) into n from auth.users where id = donor;
  perform pg_temp.e2e_check('28_delete_my_account_erases_identity', n = 0, n::text);

  execute 'reset role';
  select column_default into v from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'availability';
  perform pg_temp.e2e_check('24_new_profiles_default_unlisted', v like '%Unavailable%', v);
end;
$$;

select name, current_setting('e2e.t_' || name, true) as result
from unnest(array[
  '01_profile_email_bound', '02_invalid_blood_group_rejected', '03_directory_lists_opted_in_donor',
  '04_directory_hides_unavailable', '05_directory_hides_donation_date', '06_cannot_read_other_profile',
  '07_request_created_as_draft', '08_retry_is_idempotent', '09_direct_insert_blocked',
  '10_requester_sees_own_request', '11_donor_cannot_see_request', '12_coordinator_sees_queue',
  '13_coordinator_reviews', '14_match_not_ready', '15_match_needs_approval',
  '16_requester_sees_notification', '17_mark_notification_read', '18_cannot_forge_notification',
  '19_donor_cannot_see_others_notifications', '20_review_time_from_db_clock', '21_self_edit_clears_verification',
  '22_applicant_cannot_set_review_fields', '23_expired_contact_release_hidden', '24_new_profiles_default_unlisted',
  '25_coordinator_needs_two_step', '26_export_my_data', '27_delete_refused_while_request_open',
  '28_delete_my_account_erases_identity', '29_p2p_request_pending', '30_p2p_no_contacts_before_accept',
  '31_p2p_contacts_after_accept', '32_p2p_chat_visible_to_participant', '33_p2p_chat_hidden_from_others',
  '34_incomplete_profile_blocked', '35_ai_quota_and_alert_claim', '36_minor_dob_rejected',
  '37_phone_stored_encrypted'
]) as name;

rollback;
