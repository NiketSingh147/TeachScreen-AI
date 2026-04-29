"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CORE_QUESTIONS } from "@/lib/questions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sparkles, ClipboardList, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";

type ResultType = {
  question: string;
  answer: string;
  score: number;
  feedback: string;
  relevant_keywords: string[];
  irrelevant_keywords: string[];
  missing_concepts: string[];
  negative_signals: string[];
};

export default function TestPage() {
  const router = useRouter();
  const [answers, setAnswers] = useState<string[]>(CORE_QUESTIONS.map(() => ""));
  const [results, setResults] = useState<ResultType[]>([]);
  const [loading, setLoading] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  const handleChange = (index: number, value: string) => {
    const updated = [...answers];
    updated[index] = value;
    setAnswers(updated);
  };

  const handleEvaluate = async () => {
    setLoading(true);
    setResults([]);

    const payload = {
      questions: CORE_QUESTIONS.map((q, i) => ({
        question: q,
        answer: answers[i],
      })),
    };

    try {
      const res = await fetch("/api/assess", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      setResults(data.questions || []);
    } catch (err) {
      console.error(err);
    }

    setLoading(false);
  };

  const handleOpenSampleResults = async () => {
    setSampleLoading(true);
    try {
      const createRes = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Sample Candidate",
          email: `sample-${Date.now()}@example.com`,
          phone: "9000000000",
          city: "Bengaluru",
        }),
      });
      if (!createRes.ok) throw new Error("Failed to create sample session");
      const { sessionId } = await createRes.json();

      const sampleQuestions = [
        "A student guessed the right answer. What would you do next?",
        "A parent says their child is not improving. How will you respond?",
        "How would you explain fractions to a class 4 student?",
      ];

      const sampleTranscript = [
        { role: "ai", content: sampleQuestions[0], timestamp: new Date().toISOString() },
        {
          role: "candidate",
          content: "I will ask the student to explain their steps and then solve a similar problem to verify understanding.",
          timestamp: new Date().toISOString(),
        },
        { role: "ai", content: sampleQuestions[1], timestamp: new Date().toISOString() },
        {
          role: "candidate",
          content: "I would reassure the parent, share strengths, diagnose learning gaps, and provide a clear weekly plan.",
          timestamp: new Date().toISOString(),
        },
        { role: "ai", content: sampleQuestions[2], timestamp: new Date().toISOString() },
        {
          role: "candidate",
          content: "I would use pizza slices and step by step visuals to show numerator and denominator with quick checks.",
          timestamp: new Date().toISOString(),
        },
      ];

      await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "completed",
          transcript: sampleTranscript,
          questions_asked: sampleQuestions,
          started_at: new Date(Date.now() - 1000 * 60 * 8).toISOString(),
          completed_at: new Date().toISOString(),
          duration_seconds: 480,
        }),
      });

      const sampleAssessment = {
        overallScore: 7.4,
        recommendation: "average",
        explanation:
          "The candidate shows strong learner intent and clear communication, with opportunities to deepen diagnostic questioning and adaptive follow-ups.",
        dimensions: {
          clarity: 7.8,
          fluency: 7.1,
          simplicity: 7.5,
          patience: 7.2,
          engagement: 7.3,
        },
        strengths: [
          "Checks conceptual understanding instead of accepting final answer only",
          "Uses practical analogies for child-friendly explanation",
          "Communicates next steps to parent with structure",
        ],
        improvements: [
          "Add more probing questions when confidence is low",
          "Increase specificity in remediation timeline",
        ],
        questions: [
          {
            question: sampleQuestions[0],
            answer: sampleTranscript[1].content,
            score: 7.1,
            feedback: "Good process-first approach with verification on a similar problem.",
            relevantKeywords: ["student reasoning", "concept check", "similar problem"],
            irrelevantKeywords: [],
            missingConcepts: ["error pattern diagnosis"],
            negativeSignals: [],
            expectedKeywords: ["reasoning explanation", "understanding check"],
            deliveryMetrics: {
              confidence: "high",
              speechSeconds: 7.2,
              pauseCount: 1,
              longPauseCount: 0,
              avgVolume: 0.029,
              pitchVariance: 26.3,
            },
          },
          {
            question: sampleQuestions[1],
            answer: sampleTranscript[3].content,
            score: 7.8,
            feedback: "Balanced parent communication with plan and accountability.",
            relevantKeywords: ["reassure", "learning gap diagnosis", "weekly plan"],
            irrelevantKeywords: [],
            missingConcepts: ["progress measurement cadence"],
            negativeSignals: [],
            expectedKeywords: ["investigate root issue", "action plan", "transparent communication"],
            deliveryMetrics: {
              confidence: "medium",
              speechSeconds: 8.1,
              pauseCount: 2,
              longPauseCount: 0,
              avgVolume: 0.023,
              pitchVariance: 21.8,
            },
          },
          {
            question: sampleQuestions[2],
            answer: sampleTranscript[5].content,
            score: 7.3,
            feedback: "Simple real-world explanation and clear sequencing for young learners.",
            relevantKeywords: ["visual analogy", "step by step", "quick checks"],
            irrelevantKeywords: [],
            missingConcepts: ["misconception handling example"],
            negativeSignals: [],
            expectedKeywords: ["child-friendly analogy", "sequenced explanation", "understanding checks"],
            deliveryMetrics: {
              confidence: "high",
              speechSeconds: 6.8,
              pauseCount: 1,
              longPauseCount: 0,
              avgVolume: 0.027,
              pitchVariance: 24.1,
            },
          },
        ],
      };

      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(`assessment:${sessionId}`, JSON.stringify(sampleAssessment));
      }

      router.push(`/results/${sessionId}`);
    } catch (error) {
      console.error(error);
    } finally {
      setSampleLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 gradient-mesh overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-primary/5 rounded-full blur-3xl animate-float" />
        <div
          className="absolute bottom-20 right-10 w-96 h-96 bg-accent/10 rounded-full blur-3xl animate-float"
          style={{ animationDelay: "1s" }}
        />
      </div>

      <div className="relative container mx-auto px-4 py-10 max-w-5xl">
        <div className="mb-8 animate-fade-in-up">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full text-primary text-sm font-medium mb-4">
            <Sparkles className="h-4 w-4" />
            Internal QA Tool
          </div>
          <h1 className="text-4xl font-bold text-gray-800">Test Evaluation Page</h1>
          <p className="text-gray-600 mt-2">
            Use this page to run semantic assessment checks against core interview questions.
          </p>
        </div>

        <Card className="shadow-xl border-0 bg-white/85 backdrop-blur-sm animate-fade-in-up stagger-1">
          <CardHeader>
            <CardTitle className="text-xl flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-primary" />
              Candidate Answers
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {CORE_QUESTIONS.map((q, i) => (
              <div
                key={i}
                className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-0.5"
              >
                <p className="font-semibold text-slate-800 mb-2">{q}</p>
                <textarea
                  className="w-full border border-slate-200 rounded-lg p-3 bg-white focus:outline-none focus:ring-2 focus:ring-primary/30"
                  rows={3}
                  placeholder="Type your answer..."
                  value={answers[i]}
                  onChange={(e) => handleChange(i, e.target.value)}
                />
              </div>
            ))}

            <Button
              onClick={handleEvaluate}
              disabled={loading}
              className="mt-2 h-12 px-6 text-base gradient-accent text-white rounded-xl shadow-lg hover:shadow-xl transition-all"
            >
              {loading ? "Evaluating..." : "Evaluate Answers"}
            </Button>
            <Button
              onClick={handleOpenSampleResults}
              disabled={sampleLoading}
              variant="outline"
              className="h-12 px-6 text-base rounded-xl border-primary/30 text-primary hover:bg-primary/5 transition-all"
            >
              {sampleLoading ? "Preparing Sample..." : "View Sample Results Page"}
            </Button>
          </CardContent>
        </Card>

        {results.length > 0 && (
          <div className="mt-8 space-y-5 animate-fade-in-up stagger-2">
            <h2 className="text-2xl font-semibold text-gray-800">Results</h2>

            {results.map((r, i) => (
              <Card key={i} className="shadow-lg border border-slate-200/80 bg-white/95">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <p className="font-semibold text-slate-800">{r.question}</p>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-medium ${
                        r.score >= 8
                          ? "bg-emerald-100 text-emerald-700"
                          : r.score >= 5
                          ? "bg-amber-100 text-amber-700"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {r.score}/10
                    </span>
                  </div>

                  <p className="mt-3 text-slate-700">{r.feedback}</p>

                  <div className="mt-4 grid md:grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                      <p className="font-medium text-emerald-800 mb-1 flex items-center gap-1">
                        <CheckCircle2 className="h-4 w-4" />
                        Relevant
                      </p>
                      <p className="text-emerald-700">{r.relevant_keywords?.join(", ") || "None"}</p>
                    </div>

                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                      <p className="font-medium text-amber-800 mb-1 flex items-center gap-1">
                        <AlertTriangle className="h-4 w-4" />
                        Irrelevant
                      </p>
                      <p className="text-amber-700">{r.irrelevant_keywords?.join(", ") || "None"}</p>
                    </div>

                    <div className="rounded-lg border border-rose-200 bg-rose-50 p-3">
                      <p className="font-medium text-rose-800 mb-1 flex items-center gap-1">
                        <XCircle className="h-4 w-4" />
                        Missing Concepts
                      </p>
                      <p className="text-rose-700">{r.missing_concepts?.join(", ") || "None"}</p>
                    </div>

                    <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                      <p className="font-medium text-red-800 mb-1 flex items-center gap-1">
                        <AlertTriangle className="h-4 w-4" />
                        Negative Signals
                      </p>
                      <p className="text-red-700">{r.negative_signals?.join(", ") || "None"}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
