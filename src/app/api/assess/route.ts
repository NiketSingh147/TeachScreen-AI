import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";

const ASSESSMENT_PROMPT = `You are an expert interviewer evaluating a tutor candidate for Cuemath. Analyze the interview transcript and provide a detailed assessment.

Score each dimension from 1-10 with specific evidence from the transcript:

1. Communication Clarity: Are explanations structured and easy to follow?
2. Warmth & Empathy: Does the candidate show patience and care for students?
3. Ability to Simplify: Can they break down complex ideas into simple terms?
4. Patience: Do they demonstrate strategies for struggling students?
5. English Fluency: Grammar, vocabulary, natural flow
6. Engagement Strategies: Do they show creativity in keeping students interested?

Provide your assessment as a JSON object with this exact structure:
{
  "overall_score": <number 1-10>,
  "recommendation": "ADVANCE" | "HOLD" | "REJECT",
  "summary": "<2-3 sentence overall impression>",
  "dimensions": {
    "clarity": { "score": <1-10>, "evidence": "<exact quote>", "notes": "<brief analysis>" },
    "warmth": { "score": <1-10>, "evidence": "<exact quote>", "notes": "<brief analysis>" },
    "simplification": { "score": <1-10>, "evidence": "<exact quote>", "notes": "<brief analysis>" },
    "patience": { "score": <1-10>, "evidence": "<exact quote>", "notes": "<brief analysis>" },
    "fluency": { "score": <1-10>, "evidence": "<exact quote>", "notes": "<brief analysis>" },
    "engagement": { "score": <1-10>, "evidence": "<exact quote>", "notes": "<brief analysis>" }
  },
  "strengths": ["<strength 1>", "<strength 2>"],
  "concerns": ["<concern 1>", "<concern 2>"],
  "standout_moment": "<most impressive thing they said>",
  "red_flags": ["<any concerning patterns>"]
}

Recommendation guidelines:
- ADVANCE: Score >= 7 with no major red flags
- HOLD: Score 5-7 or minor concerns that need discussion
- REJECT: Score < 5 or significant red flags`;

export async function POST(request: NextRequest) {
  try {
    const { sessionId, transcript } = await request.json();

    if (!sessionId || !transcript) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Format transcript for analysis
    const formattedTranscript = transcript
      .map((t: { role: string; content: string }) => 
        `${t.role === "ai" ? "Interviewer" : "Candidate"}: ${t.content}`
      )
      .join("\n\n");

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: ASSESSMENT_PROMPT },
          { role: "user", content: `Here is the interview transcript:\n\n${formattedTranscript}` },
        ],
        temperature: 0.3,
        max_tokens: 2000,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Groq assessment error:", errorText);
      return NextResponse.json({ error: "Assessment failed" }, { status: 500 });
    }

    const result = await response.json();
    const assessment = JSON.parse(result.choices[0].message.content);

    // Save assessment to database
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase
      .from("assessments")
      .insert({
        session_id: sessionId,
        ...assessment,
      })
      .select()
      .single();

    if (error) {
      console.error("Save assessment error:", error);
      return NextResponse.json({ error: "Failed to save assessment" }, { status: 500 });
    }

    // Update session status
    await supabase
      .from("sessions")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", sessionId);

    return NextResponse.json(data);
  } catch (error) {
    console.error("Assessment error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
