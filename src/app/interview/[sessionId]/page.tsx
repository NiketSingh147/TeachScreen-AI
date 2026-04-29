"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card } from "@/components/ui/card";
import { AIWaveform } from "@/components/interview/AIWaveform";
import { TranscriptPanel } from "@/components/interview/TranscriptPanel";
import { CameraFeed } from "@/components/interview/CameraFeed";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { useAudioFeatures } from "@/hooks/useAudioFeatures";
import { useSilenceDetection } from "@/hooks/useSilenceDetection";
import { useTTS } from "@/hooks/useTTS";
import { formatDuration } from "@/lib/utils";
import { ICEBREAKER, WRAPUP_QUESTION } from "@/lib/questions";
import type { TranscriptEntry, InterviewStage } from "@/lib/types";
import { Mic, MicOff, Loader2, Sparkles, LogOut } from "lucide-react";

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
  const [showQuitModal, setShowQuitModal] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isPreparingResults, setIsPreparingResults] = useState(false);

  const { isRecording, audioStream, startRecording, stopRecording, error: micError } = useAudioRecorder();
  const { isSpeaking, speak, stop: stopSpeaking } = useTTS();
  const { resetTurn, finalizeTurn } = useAudioFeatures(audioStream, isRecording);
  const timerRef = useRef<NodeJS.Timeout>();
  const showUserWaveform = isRecording;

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

  const addToTranscript = useCallback((role: "ai" | "candidate", content: string, audioFeatures?: TranscriptEntry["audio_features"]) => {
    const entry: TranscriptEntry = {
      role,
      content,
      timestamp: new Date().toISOString(),
      ...(audioFeatures ? { audio_features: audioFeatures } : {}),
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
    const started = await startRecording();
    if (started) resetTurn();
    setStatus(started ? "listening" : "idle");
  }, [speak, startRecording, addToTranscript, resetTurn]);

  const processResponse = useCallback(async (audioBlob: Blob, audioFeatures?: TranscriptEntry["audio_features"]) => {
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

      addToTranscript("candidate", text, audioFeatures);
      const newTranscript = [
        ...transcript,
        {
          role: "candidate" as const,
          content: text,
          timestamp: new Date().toISOString(),
          ...(audioFeatures ? { audio_features: audioFeatures } : {}),
        },
      ];
      await saveProgress(newTranscript);

      // Check if answer is too short
      const wordCount = text.trim().split(/\s+/).length;
      if (wordCount < 5 && followUpCount < 2) {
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
          forceFollowUp: stage === "core" && followUpCount < 1,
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
    // Enforce at least one follow-up for each core question.
    if (stage === "core" && followUpCount < 1) {
      setFollowUpCount((c) => c + 1);
      await speakAndRecord("Before we move on, can you go one level deeper and give a concrete step-by-step example?");
      return;
    }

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
        // Keep conversation depth for realistic duration target before wrap-up.
        if (elapsedTime < 480) {
          setFollowUpCount((c) => c + 1);
          await speakAndRecord("Before the final question, share one more real classroom moment and how you adapted your teaching.");
          return;
        }
        setStage("wrapup");
        await speakAndRecord(WRAPUP_QUESTION);
      }
    } else if (stage === "wrapup") {
      await completeInterview();
    }
  }, [stage, followUpCount, questionIndex, session, speakAndRecord, elapsedTime]);

  const completeInterview = useCallback(async () => {
    setStage("complete");
    setStatus("speaking");
    setCameraEnabled(false);
    
    const closingMessage = `That's everything! Thank you so much, ${session?.candidate?.name}. Your responses have been recorded and our team will be in touch within 2 business days.`;
    const closingEntry = addToTranscript("ai", closingMessage);
    const finalTranscript = [...transcript, closingEntry];
    await speak(closingMessage);

    // Start showing the result preparation screen
    setIsPreparingResults(true);

    // Save final transcript and trigger assessment
    await fetch(`/api/sessions/${params.sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcript: finalTranscript,
        status: "completed",
        completed_at: new Date().toISOString(),
        duration_seconds: elapsedTime,
      }),
    });

    // Trigger assessment
    const assessRes = await fetch("/api/assess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: params.sessionId,
        transcript: finalTranscript,
        questionsAsked: session?.questions_asked || [],
      }),
    });
    if (assessRes.ok && typeof window !== "undefined") {
      const assessmentPayload = await assessRes.json();
      window.sessionStorage.setItem(`assessment:${params.sessionId}`, JSON.stringify(assessmentPayload));
    } else if (!assessRes.ok) {
      const errorText = await assessRes.text();
      console.error("Assessment request failed:", errorText);
    }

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
    if (!isRecording) {
      const started = await startRecording();
      setStatus(started ? "listening" : "idle");
      return;
    }

    const blob = await stopRecording();
    if (blob) {
      const audioFeatures = finalizeTurn();
      await processResponse(blob, audioFeatures);
      return;
    }
    setStatus("listening");
  }, [isRecording, processResponse, startRecording, stopRecording, finalizeTurn]);

  const getProgress = () => {
    const stages = { welcome: 0, icebreaker: 20, core: 30, wrapup: 90, complete: 100 };
    const base = stages[stage];
    if (stage === "core" && session?.questions_asked) {
      const perQuestion = 60 / session.questions_asked.length;
      return base + questionIndex * perQuestion;
    }
    return base;
  };

  const handleReturnToHomepage = useCallback(() => {
    setShowQuitModal(false);
    stopSpeaking();
    void stopRecording?.();
    audioStream?.getTracks().forEach((track) => track.stop());
    router.push("/");
  }, [audioStream, router, stopRecording, stopSpeaking]);

  const handleSkipToResults = useCallback(async () => {
    if (isExiting) return;
    setIsExiting(true);
    setShowQuitModal(false);

    stopSpeaking();
    const recordedBlob = isRecording ? await stopRecording() : null;
    if (recordedBlob) {
      // Intentionally ignored: preserves current flow behavior while stopping safely.
    }
    audioStream?.getTracks().forEach((track) => track.stop());

    try {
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

      const assessRes = await fetch("/api/assess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: params.sessionId,
          transcript,
          questionsAsked: session?.questions_asked || [],
        }),
      });
      if (assessRes.ok && typeof window !== "undefined") {
        const assessmentPayload = await assessRes.json();
        window.sessionStorage.setItem(`assessment:${params.sessionId}`, JSON.stringify(assessmentPayload));
      } else if (!assessRes.ok) {
        const errorText = await assessRes.text();
        console.error("Assessment request failed:", errorText);
      }
    } catch (error) {
      console.error("Skip to results error:", error);
    } finally {
      setIsExiting(false);
      router.push(`/results/${params.sessionId}`);
    }
  }, [audioStream, elapsedTime, isExiting, isRecording, params.sessionId, router, session, stopRecording, stopSpeaking, transcript]);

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
    <main className="min-h-screen bg-gradient-to-br from-white via-purple-50 to-slate-100">
      {/* Progress Bar */}
      <div className="bg-white/80 backdrop-blur-sm border-b sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-gray-700">
                {stage === "welcome" && "Ready to begin"}
                {stage === "icebreaker" && "Getting to know you"}
                {stage === "core" && `Question ${questionIndex + 1} of ${session?.questions_asked?.length || 4}`}
                {stage === "wrapup" && "Final Question"}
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
                onClick={() => setShowQuitModal(true)}
                className="bg-white border border-gray-200 hover:bg-purple-50 hover:text-purple-700 hover:border-purple-300 px-4 py-2 rounded-lg text-gray-700 transition-colors"
              >
                <LogOut className="h-4 w-4 mr-1" />
                Quit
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
              <Card className="p-4 bg-purple-50 border-purple-200 animate-fade-in-up stagger-2">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-purple-100 rounded-lg">
                    <Sparkles className="h-4 w-4 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-purple-700 mb-1">Quick Tip</p>
                    <p className="text-sm text-purple-700">{tips[currentTip]}</p>
                  </div>
                </div>
              </Card>
            )}
          </div>

          {/* Center: Interview Area */}
          <div className="lg:col-span-2 space-y-4">
            {/* AI and Candidate Visualizers */}
            <div className="grid md:grid-cols-2 gap-6">
              {/* AI Side */}
              <Card className={`p-6 transition-all duration-300 ${
                status === "speaking" 
                  ? "ring-2 ring-purple-400/50 bg-purple-50" 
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
                  ? "ring-2 ring-purple-400/50 bg-purple-50" 
                  : status === "processing"
                  ? "ring-2 ring-purple-400/50 bg-purple-100"
                  : "bg-white"
              }`}>
                <div className="flex flex-col items-center">
                  <div className="relative">
                    {showUserWaveform ? (
                      <AIWaveform
                        isSpeaking={showUserWaveform}
                        containerClassName="bg-green-50 ring-2 ring-green-300/70"
                        barClassName="!bg-green-500"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center">
                        <Mic className="h-7 w-7 text-gray-400" />
                      </div>
                    )}
                    {status === "listening" && (
                      <div className="absolute -inset-4 rounded-full animate-ripple bg-purple-500/10" />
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
                  className="bg-purple-600 hover:bg-purple-700 text-white px-8 py-6 text-lg rounded-xl shadow-md transition-all"
                >
                  <Mic className="mr-2 h-5 w-5" />
                  Begin Interview
                </Button>
              ) : status === "listening" ? (
                <Button 
                  size="lg" 
                  onClick={async () => {
                    await handleDoneSpeaking();
                  }}
                  className="bg-purple-600 hover:bg-purple-700 text-white px-8 py-6 rounded-xl shadow-md transition-all"
                >
                  Done Speaking
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-6 space-y-4 w-full">
          {currentQuestion && stage !== "welcome" && (
            <div className="bg-[rgb(126_103_200/52%)] rounded-xl p-5 shadow-md animate-fade-in-up">
              <p className="text-black text-xl font-[1000] mb-2">Current Question:</p>
              <p className="text-black text-lg font-[500] leading-relaxed">{currentQuestion}</p>
            </div>
          )}

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
            <TranscriptPanel
              transcript={transcript}
              className="h-[350px] rounded-none border-0 bg-transparent shadow-none p-0"
            />
          </div>

          {micError && (
            <p className="text-center text-red-600 text-sm">{micError}</p>
          )}
        </div>
      </div>

      {showQuitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setShowQuitModal(false)} />
          <div className="relative w-full max-w-md bg-white rounded-xl shadow-lg p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Exit Interview?</h3>
            <div className="space-y-3">
              <Button
                onClick={handleReturnToHomepage}
                className="w-full bg-red-500 hover:bg-red-600 text-white"
                disabled={isExiting}
              >
                Return to Homepage
              </Button>
              <Button
                onClick={handleSkipToResults}
                className="w-full bg-purple-600 hover:bg-purple-700 text-white"
                disabled={isExiting}
              >
                Skip to Results
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowQuitModal(false)}
                className="w-full border border-gray-300"
                disabled={isExiting}
              >
                Resume Interview
              </Button>
            </div>
          </div>
        </div>
      )}

      {isPreparingResults && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gradient-to-br from-purple-900/95 to-purple-800/95 backdrop-blur-md">
          <div className="flex flex-col items-center justify-center space-y-6 text-center">
            {/* Animated Loading Spinner */}
            <div className="relative w-20 h-20">
              <div className="absolute inset-0 rounded-full border-4 border-purple-300/30 border-t-purple-400" style={{
                animation: 'spin 2s linear infinite'
              }} />
              <div className="absolute inset-2 rounded-full border-3 border-purple-400/40 border-t-purple-300" style={{
                animation: 'spin 3s linear infinite reverse'
              }} />
              <Loader2 className="absolute inset-0 m-auto h-8 w-8 text-purple-300 animate-pulse" />
            </div>

            {/* Main Text */}
            <div className="space-y-2">
              <h2 className="text-3xl font-bold text-white">Preparing Your Results</h2>
              <p className="text-lg text-purple-100">Our AI is analyzing your interview...</p>
            </div>

            {/* Progress Steps */}
            <div className="space-y-3 w-full max-w-sm">
              <div className="flex items-center gap-3 text-purple-100">
                <div className="w-8 h-8 rounded-full bg-purple-500 flex items-center justify-center text-white text-sm font-bold">✓</div>
                <span>Interview recorded</span>
              </div>
              <div className="flex items-center gap-3 text-purple-200 animate-pulse">
                <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-purple-300 animate-bounce" />
                </div>
                <span>Evaluating responses</span>
              </div>
              <div className="flex items-center gap-3 text-purple-300">
                <div className="w-8 h-8 rounded-full border-2 border-purple-400" />
                <span>Generating feedback</span>
              </div>
            </div>

            {/* Status Message */}
            <p className="text-sm text-purple-200 mt-4">This usually takes 15-30 seconds...</p>
          </div>

          <style>{`
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
            @keyframes bounce {
              0%, 100% { transform: scale(1); }
              50% { transform: scale(1.2); }
            }
          `}</style>
        </div>
      )}
    </main>
  );
}
