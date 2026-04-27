# AI Tutor Screener

AI-powered voice interviewer for screening tutor candidates. Conducts 10-minute voice conversations, assesses candidates on soft skills, and produces structured evaluation reports.

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Styling**: Tailwind CSS + shadcn/ui components
- **Voice Recording**: Browser MediaRecorder API
- **Transcription**: Groq Whisper API (whisper-large-v3)
- **AI Conversation**: Groq API (llama-3.3-70b-versatile)
- **Text-to-Speech**: ElevenLabs (with Web Speech API fallback)
- **Database**: Supabase (PostgreSQL)
- **Auth**: Supabase Auth

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Set up Supabase

1. Create a new Supabase project at https://supabase.com
2. Run the schema in `supabase/schema.sql` in the SQL editor
3. Create an admin user in Authentication > Users

### 3. Configure environment variables

Copy `.env.local.example` to `.env.local` and fill in:

```
GROQ_API_KEY=           # Get from https://console.groq.com
ELEVENLABS_API_KEY=     # Get from https://elevenlabs.io
ELEVENLABS_VOICE_ID=    # Default: 21m00Tcm4TlvDq8ikWAM (Rachel)
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

### 4. Run development server

```bash
npm run dev
```

## Features

### Candidate Side
- Landing page with registration form
- 10-minute voice interview with AI
- Real-time transcription and conversation
- Automatic silence detection
- Progress tracking

### Admin Side
- Dashboard with candidate stats
- Filter by recommendation (Advance/Hold/Reject)
- Detailed candidate reports with:
  - Dimension scores with evidence
  - Strengths and concerns
  - Full transcript
  - Admin notes and actions
- Question bank management
- CSV export

## Deployment

Deploy to Vercel:

```bash
vercel
```

Set all environment variables in Vercel dashboard.
