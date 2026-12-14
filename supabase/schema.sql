-- Run this SQL script once in your Supabase SQL Editor
-- Creates a single shared `career_saves` table for all authenticated users with strict Row Level Security (RLS).

CREATE TABLE IF NOT EXISTS public.career_saves (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  director_name TEXT NOT NULL,
  franchise_id TEXT NOT NULL,
  season INTEGER NOT NULL DEFAULT 1,
  save_data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_career_saves_user_updated
  ON public.career_saves (user_id, updated_at DESC);

-- Enable Row Level Security
ALTER TABLE public.career_saves ENABLE ROW LEVEL SECURITY;

-- Policies: Users can ONLY read, insert, update, and delete their own rows
DROP POLICY IF EXISTS "Users can view their own career saves" ON public.career_saves;
CREATE POLICY "Users can view their own career saves"
  ON public.career_saves
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own career saves" ON public.career_saves;
CREATE POLICY "Users can insert their own career saves"
  ON public.career_saves
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own career saves" ON public.career_saves;
CREATE POLICY "Users can update their own career saves"
  ON public.career_saves
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own career saves" ON public.career_saves;
CREATE POLICY "Users can delete their own career saves"
  ON public.career_saves
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
