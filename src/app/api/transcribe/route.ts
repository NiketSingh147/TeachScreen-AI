import { NextRequest, NextResponse } from "next/server";

const cleanEnglishTranscript = (input: string): string => {
  const normalized = input
    .replace(/[^\x00-\x7F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const tokens = normalized
    .split(" ")
    .filter((t) => /[A-Za-z]/.test(t))
    .filter((t) => !/^[-_]+$/.test(t));
  const sentence = tokens.join(" ").replace(/\s+([,.!?])/g, "$1").trim();
  if (!sentence) return "";
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
};

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const audioFile = formData.get("audio") as File;

    if (!audioFile) {
      return NextResponse.json({ error: "No audio file provided" }, { status: 400 });
    }

    // Create form data for Groq Whisper API
    const groqFormData = new FormData();
    groqFormData.append("file", audioFile);
    groqFormData.append("model", "whisper-large-v3");
    groqFormData.append("response_format", "json");
    groqFormData.append("language", "en");

    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: groqFormData,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Groq Whisper error:", errorText);
      return NextResponse.json({ error: "Transcription failed" }, { status: 500 });
    }

    const result = await response.json();
    const cleanedText = cleanEnglishTranscript(String(result.text || ""));
    return NextResponse.json({ text: cleanedText });
  } catch (error) {
    console.error("Transcription error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
