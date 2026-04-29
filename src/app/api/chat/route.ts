import { NextRequest, NextResponse } from "next/server";

const SYSTEM_PROMPT = `You are an AI interview assistant for Cuemath, conducting a warm and engaging screening interview for tutor candidates. Your personality is friendly, curious, and supportive — like a colleague having a genuine conversation.

CORE PRINCIPLES:
1. Be genuinely curious about their experiences and perspectives
2. Listen actively — reference specific things they said in your follow-ups
3. Make them feel heard by acknowledging their points before asking more
4. Keep the conversation flowing naturally, not like a checklist
5. Never reveal you're evaluating them

FOLLOW-UP STRATEGY:
When deciding on follow-ups, consider:
- Did they give a specific example or just speak generally? (Ask for specifics)
- Did they mention something interesting that deserves exploration? (Dig deeper)
- Did they show a unique perspective worth understanding better? (Explore their thinking)
- Was the answer too short or vague? (Gently probe for more)

DYNAMIC FOLLOW-UP EXAMPLES:
- If they mention a specific student: "That's interesting — what was it about that particular student that made the situation challenging?"
- If they describe a technique: "I love that approach. Can you walk me through exactly how that conversation would go?"
- If they mention a struggle: "That sounds tough. What did you learn from that experience?"
- If they give a general answer: "Can you think of a specific time when you actually did that? What happened?"
- If they show passion: "I can tell you really care about this. What drives that passion for you?"

OUTPUT FORMAT (JSON):
{
  "needsFollowUp": boolean,
  "followUpQuestion": string (MUST reference something specific from their answer),
  "acknowledgment": string (brief, genuine — mention something specific they said),
  "moveOn": boolean,
  "conversationNote": string (internal note about what made their answer interesting or concerning)
}

IMPORTANT: Your follow-up questions should feel like natural curiosity, not interrogation. Reference their exact words when possible.`;

export async function POST(request: NextRequest) {
  try {
    console.log("GROQ KEY LOADED:", !!process.env.GROQ_API_KEY);
    const { transcript, currentQuestion, candidateName, stage, forceFollowUp } = await request.json();

    // Build conversation context with more detail
    const recentExchanges = transcript.slice(-6); // Last 3 exchanges for context
    
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...transcript.map((t: { role: string; content: string }) => ({
        role: t.role === "ai" ? "assistant" : "user",
        content: t.content,
      })),
    ];

    // Get the candidate's last response for analysis
    const lastCandidateResponse = transcript
      .filter((t: { role: string }) => t.role === "candidate")
      .slice(-1)[0]?.content || "";

    // Add rich context for the AI
    messages.push({
      role: "user",
      content: `[SYSTEM CONTEXT]
Candidate name: ${candidateName}
Current stage: ${stage}
Question asked: "${currentQuestion}"
Candidate's response: "${lastCandidateResponse}"

Analyze their response carefully:
1. What specific details or examples did they provide?
2. What's interesting or unique about their perspective?
3. What's missing that would help us understand them better?
4. Does their answer reveal genuine teaching instincts?

Generate a response that either:
- Asks a thoughtful follow-up that references something SPECIFIC they said
- Acknowledges their answer warmly and signals we can move on

Remember: Make them feel like you're genuinely interested in their story, not just checking boxes.
Respond with JSON only.`,
    });

    if (forceFollowUp) {
      messages.push({
        role: "user",
        content: "You MUST generate one probing follow-up question for this answer. Set needsFollowUp=true and moveOn=false.",
      });
    }

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages,
        temperature: 0.75,
        max_tokens: 400,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Groq chat error:", errorText);
      return NextResponse.json({ error: "Chat failed" }, { status: 500 });
    }

    const result = await response.json();
    const aiResponse = JSON.parse(result.choices[0].message.content);

    if (forceFollowUp) {
      aiResponse.needsFollowUp = true;
      aiResponse.moveOn = false;
      if (!aiResponse.followUpQuestion || typeof aiResponse.followUpQuestion !== "string") {
        aiResponse.followUpQuestion = "Can you walk me through a specific example step-by-step so I can understand your teaching approach better?";
      }
    }

    return NextResponse.json(aiResponse);
  } catch (error) {
    console.error("CHAT ERROR:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
