-- Run this script in your Supabase SQL Editor to create the donation_requests table and its security policies
CREATE TABLE IF NOT EXISTS public.donation_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    requester_name TEXT,
    donor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    blood_group TEXT,
    hospital_name TEXT,
    units INT DEFAULT 1,
    safe_message TEXT,
    contact_number TEXT,
    status TEXT DEFAULT 'Pending', -- Pending, Accepted, Declined
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.donation_requests ENABLE ROW LEVEL SECURITY;

-- Select policy: Allow users to see requests they either sent (requester_id) or received (donor_id)
DROP POLICY IF EXISTS "Users can view their own received or sent requests" ON public.donation_requests;
CREATE POLICY "Users can view their own received or sent requests" ON public.donation_requests
    FOR SELECT USING (auth.uid() = requester_id OR auth.uid() = donor_id);

-- Insert policy: Any authenticated user can create a request
DROP POLICY IF EXISTS "Users can insert donation requests" ON public.donation_requests;
CREATE POLICY "Users can insert donation requests" ON public.donation_requests
    FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Update policy: Allow the donor or requester to update the status (accept/decline)
DROP POLICY IF EXISTS "Users can update their received or sent requests" ON public.donation_requests;
CREATE POLICY "Users can update their received or sent requests" ON public.donation_requests
    FOR UPDATE USING (auth.uid() = donor_id OR auth.uid() = requester_id);
