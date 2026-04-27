import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { getRandomQuestions } from "@/lib/questions";

export async function POST(request: NextRequest) {
  try {
    const { name, email, phone, city } = await request.json();

    if (!name || !email || !phone || !city) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 });
    }

    const supabase = createServiceRoleClient();

    // Create candidate
    const { data: candidate, error: candidateError } = await supabase
      .from("candidates")
      .insert({ name, email, phone, city })
      .select()
      .single();

    if (candidateError) {
      console.error("Candidate creation error:", candidateError);
      return NextResponse.json({ error: "Failed to create candidate" }, { status: 500 });
    }

    // Create session with random questions
    const questions = getRandomQuestions(4);
    const { data: session, error: sessionError } = await supabase
      .from("sessions")
      .insert({
        candidate_id: candidate.id,
        status: "pending",
        transcript: [],
        questions_asked: questions,
      })
      .select()
      .single();

    if (sessionError) {
      console.error("Session creation error:", sessionError);
      return NextResponse.json({ error: "Failed to create session" }, { status: 500 });
    }

    return NextResponse.json({ sessionId: session.id, candidateName: name });
  } catch (error) {
    console.error("Session creation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
