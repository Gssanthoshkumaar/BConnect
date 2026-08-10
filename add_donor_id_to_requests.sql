-- Run this in your Supabase SQL Editor to link donors directly to emergency blood requests they accept
ALTER TABLE public.blood_requests ADD COLUMN IF NOT EXISTS donor_id UUID REFERENCES public.profiles(id);
