-- Tech Blueprint Architect: Supabase Database Schema
-- Run this in your Supabase SQL editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── blueprints table ──────────────────────────────────────
CREATE TABLE blueprints (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id TEXT NOT NULL,            -- Clerk anonymous user ID
  title TEXT NOT NULL,                 -- Auto-generated or user-renamed (first 50 chars of input)
  input_text TEXT NOT NULL,            -- Original user input
  comfort_level TEXT NOT NULL,         -- 'visual' | 'scripter'
  primary_goal TEXT NOT NULL,          -- 'personal' | 'saas'
  text_result TEXT NOT NULL,           -- Markdown blueprint from AI
  workflow_json JSONB NOT NULL,        -- React Flow nodes/edges JSON
  is_starred BOOLEAN DEFAULT false,    -- User favorited
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ── Index for fast session-based queries ──────────────────
CREATE INDEX idx_blueprints_session_created
  ON blueprints(session_id, created_at DESC);

-- ── Row Level Security ────────────────────────────────────
ALTER TABLE blueprints ENABLE ROW LEVEL SECURITY;

-- Users can only SELECT their own session's blueprints
CREATE POLICY "Users can view own blueprints"
  ON blueprints FOR SELECT
  USING (session_id = auth.jwt() ->> 'sub');

-- Users can only INSERT blueprints for their own session
CREATE POLICY "Users can insert own blueprints"
  ON blueprints FOR INSERT
  WITH CHECK (session_id = auth.jwt() ->> 'sub');

-- Users can only UPDATE their own blueprints
CREATE POLICY "Users can update own blueprints"
  ON blueprints FOR UPDATE
  USING (session_id = auth.jwt() ->> 'sub');

-- Users can only DELETE their own blueprints
CREATE POLICY "Users can delete own blueprints"
  ON blueprints FOR DELETE
  USING (session_id = auth.jwt() ->> 'sub');

-- ── Auto-update updated_at ────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_blueprints_updated_at
  BEFORE UPDATE ON blueprints
  FOR EACH ROW
  EXECUTE PROCEDURE update_updated_at_column();
