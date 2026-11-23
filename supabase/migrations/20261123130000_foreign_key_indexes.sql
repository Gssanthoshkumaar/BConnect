-- Index every foreign key column that had no supporting index (reported by
-- the Supabase Performance Advisor after the audit remediation was applied).
-- Without these, joins and ON DELETE cascades/restrict checks scan whole tables.

create index if not exists blood_requests_assigned_donor_idx on public.blood_requests (assigned_donor_id);
create index if not exists blood_requests_consent_idx on public.blood_requests (consent_id);
create index if not exists contact_releases_approved_by_idx on public.contact_releases (approved_by);
create index if not exists contact_releases_donor_idx on public.contact_releases (donor_id);
create index if not exists contact_releases_requester_idx on public.contact_releases (requester_id);
create index if not exists coordinator_memberships_granted_by_idx on public.coordinator_memberships (granted_by);
create index if not exists donation_history_donor_idx on public.donation_history (donor_id);
create index if not exists donation_requests_donor_idx on public.donation_requests (donor_id);
create index if not exists donor_eligibility_reviews_donor_idx on public.donor_eligibility_reviews (donor_id);
create index if not exists donor_eligibility_reviews_reviewed_by_idx on public.donor_eligibility_reviews (reviewed_by);
create index if not exists match_approvals_approved_by_idx on public.match_approvals (approved_by);
create index if not exists match_approvals_donor_idx on public.match_approvals (donor_id);
create index if not exists match_approvals_eligibility_review_idx on public.match_approvals (eligibility_review_id);
create index if not exists notifications_request_idx on public.notifications (request_id);
-- Also serves the pending-application cap trigger.
create index if not exists organization_applications_applicant_idx on public.organization_applications (applicant_id, review_status);
create index if not exists organization_applications_reviewed_by_idx on public.organization_applications (reviewed_by);
create index if not exists request_audit_log_actor_idx on public.request_audit_log (actor_id);
create index if not exists request_audit_log_organization_idx on public.request_audit_log (organization_id);
create index if not exists request_consents_requester_idx on public.request_consents (requester_id);
