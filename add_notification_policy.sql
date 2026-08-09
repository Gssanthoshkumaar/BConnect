-- Run this SQL in your Supabase SQL Editor to allow users to send messages (inserts notifications)
DROP POLICY IF EXISTS "Authenticated users can insert notifications" ON public.notifications;
CREATE POLICY "Authenticated users can insert notifications" ON public.notifications 
FOR INSERT WITH CHECK (auth.role() = 'authenticated');
