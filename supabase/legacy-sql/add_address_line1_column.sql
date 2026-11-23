-- Run this in your Supabase SQL Editor to add the address_line1 column to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address_line1 TEXT;
