"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";
import { MicVisualizer } from "@/components/interview/MicVisualizer";
import { AIWaveform } from "@/components/interview/AIWaveform";
import { TranscriptPanel } from "@/components/interview/TranscriptPanel";
import { CameraFeed } from "@/components/interview/CameraFeed";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { useSilenceDetection } from "@/hooks/useSilenceDetection";
import { useTTS } from "@/hooks/useTTS";
import { formatDuration } from "@/lib/utils";
import { ICEBREAKER, WRAPUP_QUESTION } from "@/lib/questions";
import type { TranscriptEntry, InterviewStage } from "@/lib/types";
import { Mic, MicOff, Loader2, Sparkles, Video, VideoOff } from "lucide-react";

type Status = "idle" | "listening" | "processing" | "speaking";

export default function InterviewPage({
  params,
}: {
  params: { sessionId: string };
}) {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<Status>("idle");
  const [stage, setStage] = useState<InterviewStage>("welcome");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [micPermission, setMicPermission] = useState<boolean | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [showTip, setShowTip] = useState(true);

  const { isRecording, audioStream, startRecording, stopRecording, error: micError } = useAudioRecorder();
  const { isSpeaking, speak, stop: stopSpeaking } = useTTS();
  const timerRef = useRef<NodeJS.Timeout>();

  // Interview tips
  const tips = [
    "Take a breath before answering — it's okay to pause and think.",
    "Specific examples make your answers more memorable.",
    "Speak naturally, like you're talking to a friend.",
    "It's okay to say 'let me think about that' — we appreciate thoughtfulness.",
    "Your passion for teaching matters more than perfect answers.",
  ];
  const [currentTip, setCurrentTip] = useState(0);

  // Rotate tips
  useEffect(() => {
    const tipInterval = setInterval(() => {
      setCurrentTip((t) => (t + 1) % tips.length);
    }, 8000);
    return () => clearInterval(tipInterval);
  }, []);

  // Fetch session data
  useEffect(() => {
    async function fetchSession() {
      try {
        const res = await fetch(`/api/sessions/${params.sessionId}`);
        if (!res.ok) throw new Error("Session not found");
        const data = await res.json();
        setSession(data);
        setLoading(false);
      } catch (err) {
        router.push("/");
      }
    }
    fetchSession();
  }, [params.sessionId, router]);

  // Timer
  useEffect(() => {
    if (stage !== "welcome" && stage !== "complete") {
      timerRef.current = setInterval(() => {
        setElapsedTime((t) => t + 1);
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [stage]);

  // Check mic permission
  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        stream.getTracks().forEach((t) => t.stop());
        setMicPermission(true);
      })
      .catch(() => setMicPermission(false));
  }, []);

  const addToTranscript = useCallback((role: "ai" | "candidate", content: string) => {
    const entry: TranscriptEntry = {
      role,
      content,
      timestamp: new Date().toISOString(),
    };
    setTranscript((prev) => [...prev, entry]);
    return entry;
  }, []);

  const saveProgress = useCallback(async (newTranscript: TranscriptEntry[]) => {
    await fetch(`/api/sessions/${params.sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcript: newTranscript,
        status: "in_progress",
        started_at: new Date().toISOString(),
      }),
    });
  }, [params.sessionId]);

  const handleSilenceDetected = useCallback(async () => {
    if (status === "listening" && isRecording) {
      const blob = await stopRecording();
      if (blob) {
        await processResponse(blob);
      }
    }
  }, [status, isRecording, stopRecording]);

  useSilenceDetection({
    audioStream,
    isRecording,
    silenceDuration: 2500,
    onSilenceDetected: handleSilenceDetected,
  });

  const speakAndRecord = useCallback(async (text: string) => {
    setStatus("speaking");
    addToTranscript("ai", text);
    setCurrentQuestion(text);
    await speak(text);
    setStatus("listening");
    await startRecording();
  }, [speak, startRecording, addToTranscript]);

  const processResponse = useCallback(async (audioBlob: Blob) => {
    setStatus("processing");

    try {
      // Transcribe audio
      const formData = new FormData();
      formData.append("audio", audioBlob, "recording.webm");
      
      const transcribeRes = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      if (!transcribeRes.ok) {
        await speakAndRecord("I didn't catch that — could you repeat?");
        return;
      }

      const { text } = await transcribeRes.json();

      if (!text || text.trim().length < 3) {
        await speakAndRecord("I didn't catch that — could you repeat?");
        return;
      }

      addToTranscript("candidate", text);
      const newTranscript = [...transcript, { role: "candidate" as const, content: text, timestamp: new Date().toISOString() }];
      await saveProgress(newTranscript);

      // Check if answer is too short
      const wordCount = text.trim().split(/\s+/).length;
      if (wordCount < 5 && followUpCount < 1) {
        setFollowUpCount((c) => c + 1);
        await speakAndRecord("Could you tell me a bit more about that?");
        return;
      }

      // Get AI analysis for dynamic follow-up
      const chatRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: newTranscript,
          currentQuestion,
          candidateName: session?.candidate?.name,
          stage,
        }),
      });

      if (chatRes.ok) {
        const analysis = await chatRes.json();
        
        // Dynamic follow-up based on their specific answer
        if (analysis.needsFollowUp && followUpCount < 2) {
          setFollowUpCount((c) => c + 1);
          const followUp = analysis.followUpQuestion || "Can you give me a specific example?";
          // Add acknowledgment before follow-up if provided
          const fullResponse = analysis.acknowledgment 
            ? `${analysis.acknowledgment} ${followUp}`
            : followUp;
          await speakAndRecord(fullResponse);
          return;
        }
      }

      // Move to next question
      await moveToNextQuestion();
    } catch (error) {
      console.error("Process response error:", error);
      await speakAndRecord("I had a small technical issue. Could you repeat that?");
    }
  }, [transcript, currentQuestion, session, stage, followUpCount, addToTranscript, saveProgress, speakAndRecord]);

  const moveToNextQuestion = useCallback(async () => {
    setFollowUpCount(0);

    if (stage === "icebreaker") {
      setStage("core");
      setQuestionIndex(0);
      const question = session?.questions_asked?.[0] || "Tell me about your teaching experience.";
      await speakAndRecord(question);
    } else if (stage === "core") {
      const nextIndex = questionIndex + 1;
      if (nextIndex < (session?.questions_asked?.length || 4)) {
        setQuestionIndex(nextIndex);
        const question = session?.questions_asked?.[nextIndex];
        await speakAndRecord(question);
      } else {
        setStage("wrapup");
        await speakAndRecord(WRAPUP_QUESTION);
      }
    } else if (stage === "wrapup") {
      await completeInterview();
    }
  }, [stage, questionIndex, session, speakAndRecord]);

  const completeInterview = useCallback(async () => {
    setStage("complete");
    setStatus("speaking");
    setCameraEnabled(false);
    
    const closingMessage = `That's everything! Thank you so much, ${session?.candidate?.name}. Your responses have been recorded and our team will be in touch within 2 business days.`;
    addToTranscript("ai", closingMessage);
    await speak(closingMessage);

    // Save final transcript and trigger assessment
    await fetch(`/api/sessions/${params.sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcript,
        status: "completed",
        completed_at: new Date().toISOString(),
        duration_seconds: elapsedTime,
      }),
    });

    // Trigger assessment
    await fetch("/api/assess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: params.sessionId,
        transcript,
      }),
    });

    setTimeout(() => {
      router.push(`/results/${params.sessionId}`);
    }, 3000);
  }, [session, transcript, elapsedTime, params.sessionId, router, speak, addToTranscript]);

  const startInterview = useCallback(async () => {
    setShowTip(false);
    await fetch(`/api/sessions/${params.sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "in_progress", started_at: new Date().toISOString() }),
    });

    setStage("icebreaker");
    const welcomeMessage = `Hi ${session?.candidate?.name}, welcome! I'm the Cuemath interview assistant. This will take about 10 minutes. I'll ask you a few questions — just speak naturally, as if we're having a conversation. Let's start with an easy one: ${ICEBREAKER}`;
    await speakAndRecord(welcomeMessage);
  }, [session, params.sessionId, speakAndRecord]);

  const handleDoneSpeaking = useCallback(async () => {
    if (isRecording) {
      const blob = await stopRecording();
      if (blob) {
        await processResponse(blob);
      }
    }
  }, [isRecording, stopRecording, processResponse]);

  const getProgress = () => {
    const stages = { welcome: 0, icebreaker: 20, core: 30, wrapup: 90, complete: 100 };
    const base = stages[stage];
    if (stage === "core" && session?.questions_asked) {
      const perQuestion = 60 / session.questions_asked.length;
      return base + questionIndex * perQuestion;
    }
    return base;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gradient-mesh">
        <div className="text-center animate-fade-in-up">
          <div className="relative">
            <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
            <div className="absolute inset-0 h-12 w-12 rounded-full animate-ripple bg-primary/20 mx-auto" />
          </div>
          <p className="mt-4 text-gray-600">Preparing your interview...</p>
        </div>
      </div>
    );
  }

  if (micPermission === false) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 gradient-mesh">
        <Card className="max-w-md p-8 text-center animate-scale-in">
          <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center">
            <MicOff className="h-10 w-10 text-red-500" />
          </div>
          <h2 className="text-xl font-semibold mb-2">Microphone Access Required</h2>
          <p className="text-gray-600 mb-6">
            Please enable microphone access in your browser settings to continue with the interview.
          </p>
          <Button onClick={() => window.location.reload()} className="animate-bounce-subtle">
            Try Again
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50">
      {/* Progress Bar */}
      <div className="bg-white/80 backdrop-blur-sm border-b sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-gray-700">
                {stage === "welcome" && "Ready to begin"}
                {stage === "icebreaker" && "Getting to know you"}
                {stage === "core" && `Question ${questionIndex + 1} of ${session?.questions_asked?.length || 4}`}
                {stage === "wrapup" && "Final thoughts"}
                {stage === "complete" && "Interview Complete"}
              </span>
              {stage !== "welcome" && stage !== "complete" && (
                <span className="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded-full">
                  {formatDuration(elapsedTime)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCameraEnabled(!cameraEnabled)}
                className="text-gray-500"
              >
                {cameraEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <Progress value={getProgress()} className="h-1.5" />
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-4 md:p-6">
        {/* Main Interview Grid */}
        <div className="grid lg:grid-cols-3 gap-6 py-4">
          {/* Left: Camera Feed */}
          <div className="lg:col-span-1 space-y-4">
            <div className="animate-fade-in-up">
              <CameraFeed isActive={cameraEnabled && stage !== "complete"} />
            </div>
            
            {/* Tips Card */}
            {showTip && stage === "welcome" && (
              <Card className="p-4 bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200 animate-fade-in-up stagger-2">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-amber-100 rounded-lg">
                    <Sparkles className="h-4 w-4 text-amber-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-amber-800 mb-1">Quick Tip</p>
                    <p className="text-sm text-amber-700">{tips[currentTip]}</p>
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Center: Interview Area */}
          <div className="lg:col-span-2 space-y-6">
            {/* AI and Candidate Visualizers */}
            <div className="grid md:grid-cols-2 gap-6">
              {/* AI Side */}
              <Card className={`p-6 transition-all duration-300 ${
                status === "speaking" 
                  ? "ring-2 ring-primary/50 bg-gradient-to-br from-primary/5 to-blue-50" 
                  : "bg-white"
              }`}>
                <div className="flex flex-col items-center">
                  <div className="relative">
                    <AIWaveform isSpeaking={isSpeaking} />
                    {status === "speaking" && (
                      <div className="absolute -inset-4 rounded-full animate-ripple bg-primary/10" />
                    )}
                  </div>
                  <p className="mt-4 text-sm font-medium text-gray-700">AI Interviewer</p>
                  <p className="text-xs text-gray-500">
                    {status === "speaking" ? "Speaking..." : "Listening"}
                  </p>
                </div>
              </Card>

              {/* Candidate Side */}
              <Card className={`p-6 transition-all duration-300 ${
                status === "listening" 
                  ? "ring-2 ring-green-500/50 bg-gradient-to-br from-green-50 to-emerald-50" 
                  : status === "processing"
                  ? "ring-2 ring-blue-500/50 bg-gradient-to-br from-blue-50 to-indigo-50"
                  : "bg-white"
              }`}>
                <div className="flex flex-col items-center">
                  <div className="relative">
                    <MicVisualizer isRecording={isRecording} audioStream={audioStream} />
                    {status === "listening" && (
                      <div className="absolute -inset-4 rounded-full animate-ripple bg-green-500/10" />
                    )}
                  </div>
                  <p className="mt-4 text-sm font-medium text-gray-700">You</p>
                  <p className="text-xs text-gray-500">
                    {status === "listening" ? "Your turn to speak" : 
                     status === "processing" ? "Processing..." : "Waiting"}
                  </p>
                </div>
              </Card>
            </div>

            {/* Status Indicator */}
            <div className="flex justify-center">
              {status === "listening" && (
                <div className="inline-flex items-center gap-2 px-5 py-2.5 status-listening text-white rounded-full shadow-lg animate-scale-in">
                  <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                  <span className="font-medium">Listening... Speak now</span>
                </div>
              )}
              {status === "processing" && (
                <div className="inline-flex items-center gap-2 px-5 py-2.5 status-processing text-white rounded-full shadow-lg animate-scale-in">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="font-medium">Processing your response...</span>
                </div>
              )}
              {status === "speaking" && (
                <div className="inline-flex items-center gap-2 px-5 py-2.5 status-speaking text-white rounded-full shadow-lg animate-scale-in">
                  <div className="flex gap-0.5">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="w-1 bg-white rounded-full waveform-bar"
                        style={{ 
                          height: "16px",
                          animationDelay: `${i * 0.15}s` 
                        }}
                      />
                    ))}
                  </div>
                  <span className="font-medium">AI is speaking...</span>
                </div>
              )}
            </div>

            {/* Controls */}
            <div className="flex justify-center gap-4">
              {stage === "welcome" ? (
                <Button 
                  size="lg" 
                  onClick={startInterview}
                  className="gradient-accent text-white px-8 py-6 text-lg rounded-xl shadow-lg hover:shadow-xl transition-all animate-glow"
                >
                  <Mic className="mr-2 h-5 w-5" />
                  Begin Interview
                </Button>
              ) : status === "listening" ? (
                <Button 
                  size="lg" 
                  onClick={handleDoneSpeaking}
                  className="px-8 py-6 rounded-xl shadow-md hover:shadow-lg transition-all"
                >
                  Done Speaking
                </Button>
              ) : null}
            </div>

            {/* Current Question Display */}
            {currentQuestion && stage !== "welcome" && (
              <Card className="p-4 bg-gradient-to-r from-primary/5 to-blue-50 border-primary/20 animate-fade-in-up">
                <p className="text-sm text-gray-500 mb-1">Current Question</p>
                <p className="text-gray-800 font-medium">{currentQuestion}</p>
              </Card>
            )}

            {/* Transcript */}
            <TranscriptPanel transcript={transcript} />

            {micError && (
              <p className="text-center text-red-600 text-sm">{micError}</p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
