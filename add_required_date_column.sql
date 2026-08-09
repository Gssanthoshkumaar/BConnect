-- Run this in your Supabase SQL Editor to add the required_date column to blood_requests
ALTER TABLE public.blood_requests ADD COLUMN IF NOT EXISTS required_date TEXT;
