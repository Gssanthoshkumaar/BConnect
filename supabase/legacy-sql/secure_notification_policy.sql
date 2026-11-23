-- Run this in your Supabase SQL Editor to secure the notifications table
-- This makes sure users can ONLY read notifications that are sent directly to them!
DROP POLICY IF EXISTS "Users can view their notifications" ON public.notifications;
CREATE POLICY "Users can view their notifications" ON public.notifications 
FOR SELECT USING (auth.uid() = user_id);
