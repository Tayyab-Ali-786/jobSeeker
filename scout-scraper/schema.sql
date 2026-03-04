-- SQL structure for the Scout 'jobs' table with AI columns included
-- Run this in the Supabase SQL Editor if you are creating the table fresh
-- If the table already exists, run the ALTER TABLE commands below instead.

CREATE TABLE IF NOT EXISTS public.jobs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  title text NOT NULL,
  company text NOT NULL,
  job_link text NOT NULL UNIQUE,
  description_tags text,
  is_processed boolean DEFAULT false,
  score integer,
  reason text,
  draft text,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Note: Run these lines if the table already exists from Step 2:
-- ALTER TABLE public.jobs ADD COLUMN score integer;
-- ALTER TABLE public.jobs ADD COLUMN reason text;
-- ALTER TABLE public.jobs ADD COLUMN draft text;
