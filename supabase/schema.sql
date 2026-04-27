-- Candidates table
CREATE TABLE candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Sessions table
CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  candidate_id UUID REFERENCES candidates(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'incomplete')),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  transcript JSONB DEFAULT '[]'::jsonb,
  questions_asked JSONB DEFAULT '[]'::jsonb,
  audio_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Assessments table
CREATE TABLE assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  overall_score DECIMAL(3,1),
  recommendation TEXT CHECK (recommendation IN ('ADVANCE', 'HOLD', 'REJECT')),
  summary TEXT,
  dimensions JSONB,
  strengths JSONB DEFAULT '[]'::jsonb,
  concerns JSONB DEFAULT '[]'::jsonb,
  standout_moment TEXT,
  red_flags JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Admin notes table
CREATE TABLE admin_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  admin_id TEXT NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Admin actions table
CREATE TABLE admin_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES sessions(id) ON DELETE CASCADE,
  admin_id TEXT NOT NULL,
  action TEXT CHECK (action IN ('advance', 'reject', 'hold')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Questions table
CREATE TABLE questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  text TEXT NOT NULL,
  category TEXT DEFAULT 'core',
  active BOOLEAN DEFAULT true,
  usage_count INTEGER DEFAULT 0,
  avg_score DECIMAL(3,1),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_sessions_candidate ON sessions(candidate_id);
CREATE INDEX idx_sessions_status ON sessions(status);
CREATE INDEX idx_assessments_session ON assessments(session_id);
CREATE INDEX idx_admin_notes_session ON admin_notes(session_id);
CREATE INDEX idx_admin_actions_session ON admin_actions(session_id);

-- Row Level Security
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;

-- Policies for service role (full access)
CREATE POLICY "Service role full access on candidates" ON candidates FOR ALL USING (true);
CREATE POLICY "Service role full access on sessions" ON sessions FOR ALL USING (true);
CREATE POLICY "Service role full access on assessments" ON assessments FOR ALL USING (true);
CREATE POLICY "Service role full access on admin_notes" ON admin_notes FOR ALL USING (true);
CREATE POLICY "Service role full access on admin_actions" ON admin_actions FOR ALL USING (true);
CREATE POLICY "Service role full access on questions" ON questions FOR ALL USING (true);

-- Insert default questions
INSERT INTO questions (text, category) VALUES
  ('Explain fractions to a 9-year-old who''s confused.', 'core'),
  ('A student has been staring at a problem for 5 minutes and says they don''t understand. Walk me through exactly what you''d do.', 'core'),
  ('How do you keep a distracted 8-year-old engaged during an online session?', 'core'),
  ('Tell me about a time you had to simplify a complex idea for someone. What was the idea and how did you break it down?', 'core'),
  ('A parent messages you saying their child isn''t improving. How do you respond?', 'core'),
  ('What''s the difference between a student who''s struggling and a student who''s given up? How do you handle each?', 'core'),
  ('If a student answers a question correctly but you can tell they just guessed, what do you do?', 'core');
