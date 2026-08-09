-- ========================================================
-- B CONNECT — SUPABASE DATABASE SETUP SCHEMA & POLICIES
-- Paste and run this entire script in Supabase -> SQL Editor
-- ========================================================

-- 1. CREATE PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    phone_number TEXT,
    blood_group TEXT DEFAULT 'O+',
    date_of_birth TEXT,
    last_donation_date TEXT,
    country TEXT DEFAULT 'India',
    state TEXT,
    city TEXT,
    availability TEXT DEFAULT 'Available',
    donation_count INT DEFAULT 0,
    points INT DEFAULT 0,
    badges JSONB DEFAULT '[]'::jsonb,
    is_admin BOOLEAN DEFAULT false,
    verified BOOLEAN DEFAULT false,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 2. CREATE BLOOD REQUESTS TABLE
CREATE TABLE IF NOT EXISTS public.blood_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    requester_name TEXT,
    patient_name TEXT,
    blood_group TEXT NOT NULL,
    units INT DEFAULT 1,
    hospital_name TEXT NOT NULL,
    hospital_address TEXT,
    city TEXT NOT NULL,
    state TEXT,
    country TEXT DEFAULT 'India',
    emergency_level TEXT DEFAULT 'HIGH',
    contact_number TEXT,
    additional_notes TEXT,
    status TEXT DEFAULT 'OPEN',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 3. CREATE NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    request_id UUID REFERENCES public.blood_requests(id) ON DELETE CASCADE,
    severity TEXT DEFAULT 'HIGH',
    status TEXT DEFAULT 'unread',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- 4. CREATE DONATION HISTORY TABLE
CREATE TABLE IF NOT EXISTS public.donation_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    donor_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    recipient_name TEXT,
    hospital_name TEXT,
    blood_group TEXT,
    units INT DEFAULT 1,
    donation_date TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    status TEXT DEFAULT 'COMPLETED'
);

-- ========================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ========================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blood_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_history ENABLE ROW LEVEL SECURITY;

-- PROFILES POLICIES
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- BLOOD REQUESTS POLICIES
DROP POLICY IF EXISTS "Blood requests are viewable by everyone" ON public.blood_requests;
CREATE POLICY "Blood requests are viewable by everyone" ON public.blood_requests FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can create blood requests" ON public.blood_requests;
CREATE POLICY "Authenticated users can create blood requests" ON public.blood_requests FOR INSERT WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Users can update their own requests" ON public.blood_requests;
CREATE POLICY "Users can update their own requests" ON public.blood_requests FOR UPDATE USING (auth.uid() = requester_id);

-- NOTIFICATIONS POLICIES
DROP POLICY IF EXISTS "Users can view their notifications" ON public.notifications;
CREATE POLICY "Users can view their notifications" ON public.notifications FOR SELECT USING (auth.role() = 'authenticated');

-- DONATION HISTORY POLICIES
DROP POLICY IF EXISTS "Donation history viewable by everyone" ON public.donation_history;
CREATE POLICY "Donation history viewable by everyone" ON public.donation_history FOR SELECT USING (true);

-- ========================================================
-- AUTOMATIC PROFILE CREATION TRIGGER ON SIGNUP
-- ========================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.profiles (
    id, email, full_name, phone_number, blood_group, country, state, city
  )
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'full_name', ''),
    COALESCE(new.raw_user_meta_data->>'phone_number', ''),
    COALESCE(new.raw_user_meta_data->>'blood_group', 'O+'),
    COALESCE(new.raw_user_meta_data->>'country', 'India'),
    COALESCE(new.raw_user_meta_data->>'state', ''),
    COALESCE(new.raw_user_meta_data->>'city', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    phone_number = EXCLUDED.phone_number,
    blood_group = EXCLUDED.blood_group,
    city = EXCLUDED.city;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
