export interface Candidate {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  created_at: string;
}

export interface TranscriptEntry {
  role: "ai" | "candidate";
  content: string;
  timestamp: string;
}

export interface Session {
  id: string;
  candidate_id: string;
  status: "pending" | "in_progress" | "completed" | "incomplete";
  started_at: string | null;
  completed_at: string | null;
  duration_seconds: number | null;
  transcript: TranscriptEntry[];
  questions_asked: string[];
  audio_url: string | null;
  candidate?: Candidate;
  assessment?: Assessment;
}

export interface DimensionScore {
  score: number;
  evidence: string;
  notes: string;
}

export interface Assessment {
  id: string;
  session_id: string;
  overall_score: number;
  recommendation: "ADVANCE" | "HOLD" | "REJECT";
  summary: string;
  dimensions: {
    clarity: DimensionScore;
    warmth: DimensionScore;
    simplification: DimensionScore;
    patience: DimensionScore;
    fluency: DimensionScore;
    engagement: DimensionScore;
  };
  strengths: string[];
  concerns: string[];
  standout_moment: string;
  red_flags: string[];
  created_at: string;
}

export interface AdminNote {
  id: string;
  session_id: string;
  admin_id: string;
  note: string;
  created_at: string;
}

export interface AdminAction {
  id: string;
  session_id: string;
  admin_id: string;
  action: "advance" | "reject" | "hold";
  created_at: string;
}

export interface Question {
  id: string;
  text: string;
  category: string;
  active: boolean;
  usage_count: number;
  avg_score: number | null;
  created_at: string;
}

export type InterviewStage = "welcome" | "icebreaker" | "core" | "wrapup" | "complete";

export interface InterviewState {
  stage: InterviewStage;
  currentQuestionIndex: number;
  questionsAsked: string[];
  followUpCount: number;
  transcript: TranscriptEntry[];
}
