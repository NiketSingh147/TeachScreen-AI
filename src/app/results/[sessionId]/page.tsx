"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ArrowRight, Bot, CheckCircle2, Download, Loader2, Mail, Sparkles, User, XCircle } from "lucide-react";

type Recommendation = "good" | "average" | "needs improvement";
type DimensionKey = "clarity" | "fluency" | "simplicity" | "patience" | "engagement";

type ResultQuestion = {
  question: string;
  answer: string;
  score: number;
  feedback: string;
  strengthSignals: string[];
  detectedKeywords: string[];
  relevantKeywords: string[];
  irrelevantKeywords: string[];
  expectedKeywords: string[];
  missingConcepts: string[];
  negativeSignals: string[];
  deliveryMetrics?: {
    confidence: "low" | "medium" | "high" | "none";
    speechSeconds: number;
  };
};

type ResultPayload = {
  overallScore: number;
  recommendation: Recommendation;
  dimensions: Record<DimensionKey, number>;
  strengths: string[];
  improvements: string[];
  explanation: string;
  summary_explanation?: string;
  questions: ResultQuestion[];
  deliveryInsights?: {
    avg_words: number;
    avg_response_time: number;
    total_speech_duration: number;
    confidence_score: number;
    confidence?: "High" | "Medium" | "Low";
  };
};

const DEFAULT_DIMENSIONS: Record<DimensionKey, number> = {
  clarity: 0,
  fluency: 0,
  simplicity: 0,
  patience: 0,
  engagement: 0,
};

const DIMENSION_LABELS: Record<DimensionKey, string> = {
  clarity: "Clarity",
  fluency: "Fluency",
  simplicity: "Simplicity",
  patience: "Patience",
  engagement: "Engagement",
};

const clampScore = (score: unknown): number => {
  const value = Number(score);
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(10, value));
};

const scoreColorClasses = (score: number) => {
  if (score >= 8) return { text: "text-primary", bar: "bg-primary", pill: "bg-primary/15 border-primary/30" };
  if (score >= 5) return { text: "text-accent-foreground", bar: "bg-accent", pill: "bg-accent/15 border-accent/30" };
  return { text: "text-destructive", bar: "bg-destructive", pill: "bg-destructive/15 border-destructive/30" };
};

const scoreBand = (score: number) => {
  if (score >= 8) return "Strong";
  if (score >= 5) return "Average";
  return "Needs Focus";
};

const toStringArray = (input: unknown) =>
  Array.isArray(input)
    ? input.map((item) => (typeof item === "string" ? item.trim() : "")).filter(Boolean)
    : [];

const normalizeRecommendation = (value: unknown, score: number): Recommendation => {
  const rec = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (rec === "good" || rec === "average" || rec === "needs improvement") return rec;
  if (rec === "advance") return "good";
  if (rec === "hold") return "average";
  if (rec === "reject") return "needs improvement";
  if (score >= 8) return "good";
  if (score >= 5) return "average";
  return "needs improvement";
};

const normalizeLegacyAssessment = (assessment: any, transcript: any[], mainQuestions: string[]): ResultPayload => {
  const dimensions = {
    clarity: clampScore(assessment?.dimensions?.clarity?.score ?? assessment?.dimensions?.clarity),
    fluency: clampScore(assessment?.dimensions?.fluency?.score ?? assessment?.dimensions?.fluency),
    simplicity: clampScore(
      assessment?.dimensions?.simplicity?.score ??
        assessment?.dimensions?.simplification?.score ??
        assessment?.dimensions?.simplicity ??
        assessment?.dimensions?.simplification
    ),
    patience: clampScore(assessment?.dimensions?.patience?.score ?? assessment?.dimensions?.patience),
    engagement: clampScore(assessment?.dimensions?.engagement?.score ?? assessment?.dimensions?.engagement),
  } satisfies Record<DimensionKey, number>;

  const overallScore = clampScore(
    assessment?.overallScore ??
      assessment?.overall_score ??
      (Object.values(dimensions).reduce((sum, score) => sum + score, 0) / 5)
  );

  const explanation =
    (typeof assessment?.explanation === "string" && assessment.explanation.trim()) ||
    (typeof assessment?.summary === "string" && assessment.summary.trim()) ||
    "The score reflects communication quality, concept simplification, patience, and engagement shown in your transcript.";

  const strengths = toStringArray(assessment?.strengths);
  const improvements = toStringArray(assessment?.improvements).length
    ? toStringArray(assessment?.improvements)
    : toStringArray(assessment?.concerns);

  const transcriptQuestions = mainQuestions.map((question) => {
    const aiIndex = transcript.findIndex(
      (entry) => entry?.role === "ai" && String(entry.content || "").toLowerCase().includes(question.toLowerCase().slice(0, 16))
    );
    let answer = "";
    if (aiIndex >= 0) {
      for (let i = aiIndex + 1; i < transcript.length; i += 1) {
        if (transcript[i]?.role === "ai") break;
        if (transcript[i]?.role === "candidate") {
          answer = answer ? `${answer} ${transcript[i].content}` : String(transcript[i].content || "");
        }
      }
    }
    return {
      question,
      answer: answer || "No captured answer for this question.",
      score: overallScore,
      feedback: "Detailed per-question feedback was unavailable for this session refresh.",
      strengthSignals: [],
      detectedKeywords: [],
      relevantKeywords: [],
      irrelevantKeywords: [],
      expectedKeywords: [],
      missingConcepts: [],
      negativeSignals: [],
      deliveryMetrics: undefined,
    } satisfies ResultQuestion;
  });

  const questions = Array.isArray(assessment?.questions)
    ? assessment.questions.map((q: any) => ({
        question: typeof q?.question === "string" ? q.question : "Question",
        answer: typeof q?.answer === "string" ? q.answer : "No answer captured.",
        score: clampScore(q?.score),
        feedback: typeof q?.feedback === "string" ? q.feedback : "No additional feedback.",
        strengthSignals: toStringArray(q?.strengthSignals).length
          ? toStringArray(q?.strengthSignals)
          : toStringArray(q?.strength_signals),
        detectedKeywords: toStringArray(q?.detectedKeywords),
        relevantKeywords: toStringArray(q?.relevantKeywords),
        irrelevantKeywords: toStringArray(q?.irrelevantKeywords),
        expectedKeywords: toStringArray(q?.expectedKeywords),
        missingConcepts: toStringArray(q?.missingConcepts).length ? toStringArray(q?.missingConcepts) : toStringArray(q?.missing_concepts),
        negativeSignals: toStringArray(q?.negativeSignals).length ? toStringArray(q?.negativeSignals) : toStringArray(q?.negative_signals),
        deliveryMetrics:
          q?.deliveryMetrics && typeof q.deliveryMetrics === "object"
            ? {
                confidence:
                  q.deliveryMetrics.confidence === "high" ||
                  q.deliveryMetrics.confidence === "medium" ||
                  q.deliveryMetrics.confidence === "low" ||
                  q.deliveryMetrics.confidence === "none"
                    ? q.deliveryMetrics.confidence
                    : "none",
                speechSeconds: Number(q.deliveryMetrics.speechSeconds || 0),
              }
            : undefined,
      }))
    : transcriptQuestions;

  return {
    overallScore,
    recommendation: normalizeRecommendation(assessment?.recommendation, overallScore),
    dimensions,
    strengths,
    improvements,
    explanation,
    summary_explanation: typeof assessment?.summary_explanation === "string" ? assessment.summary_explanation : undefined,
    questions,
    deliveryInsights:
      assessment?.delivery_insights && typeof assessment.delivery_insights === "object"
        ? {
            avg_words: Number(assessment.delivery_insights.avg_words || 0),
            avg_response_time: Number(assessment.delivery_insights.avg_response_time || 0),
            total_speech_duration: Number(assessment.delivery_insights.total_speech_duration || 0),
            confidence_score: Number(assessment.delivery_insights.confidence_score || 0),
            confidence:
              assessment.delivery_insights.confidence === "High" ||
              assessment.delivery_insights.confidence === "Medium" ||
              assessment.delivery_insights.confidence === "Low"
                ? assessment.delivery_insights.confidence
                : undefined,
          }
        : undefined,
  };
};

export default function ResultsPage({
  params,
}: {
  params: { sessionId: string };
}) {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [storedAssessment, setStoredAssessment] = useState<any>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [activeDimension, setActiveDimension] = useState<DimensionKey | null>(null);
  const [chartTooltip, setChartTooltip] = useState<{ x: number; y: number; label: string; value: number } | null>(null);

  useEffect(() => {
    async function fetchSession() {
      try {
        if (typeof window !== "undefined") {
          const cached = window.sessionStorage.getItem(`assessment:${params.sessionId}`);
          if (cached) {
            setStoredAssessment(JSON.parse(cached));
          }
        }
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

  const result = useMemo(() => {
    const dbAssessment = session?.assessment?.[0] || session?.assessment;
    const assessmentSource = storedAssessment || dbAssessment || {};
    const transcript = Array.isArray(session?.transcript) ? session.transcript : [];
    const mainQuestions = Array.isArray(session?.questions_asked) ? session.questions_asked : [];
    return normalizeLegacyAssessment(assessmentSource, transcript, mainQuestions);
  }, [session, storedAssessment]);

  const questionTrendPoints = useMemo(() => {
    const width = 560;
    const height = 170;
    const count = Math.max(result.questions.length, 1);
    return result.questions.map((q, idx) => {
      const x = 24 + (idx * (width - 48)) / Math.max(1, count - 1);
      const y = height - 20 - (q.score / 10) * (height - 40);
      return { x, y, score: q.score };
    });
  }, [result.questions]);
  const trendPath = questionTrendPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const dimensionEntries = (Object.keys(DEFAULT_DIMENSIONS) as DimensionKey[]).map((key) => ({
    key,
    label: DIMENSION_LABELS[key],
    value: result.dimensions[key],
  }));

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gradient-mesh">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
          <p className="mt-4 text-muted-foreground">Loading your results...</p>
        </div>
      </div>
    );
  }

  const overallColor = scoreColorClasses(result.overallScore);
  const recommendationLabel = result.recommendation[0].toUpperCase() + result.recommendation.slice(1);

  const downloadSummary = () => {
    const transcriptLines = Array.isArray(session?.transcript)
      ? session.transcript.map((entry: any) => `${entry.role === "ai" ? "Interviewer" : "Candidate"}: ${entry.content}`)
      : [];
    const questionSummary = result.questions
      .map((q, idx) => {
        const relevant = q.relevantKeywords.length > 0 ? q.relevantKeywords.join(", ") : "None";
        const irrelevant = q.irrelevantKeywords.length > 0 ? q.irrelevantKeywords.join(", ") : "None";
        const missing = q.missingConcepts.length > 0 ? q.missingConcepts.join(", ") : "None";
        return [
          `Q${idx + 1}: ${q.question}`,
          `Score: ${Math.round(q.score)}/10`,
          `Feedback: ${q.feedback}`,
          `Strength Signals: ${q.strengthSignals.length > 0 ? q.strengthSignals.join(", ") : "None"}`,
          `Relevant Keywords: ${relevant}`,
          `Irrelevant Keywords: ${irrelevant}`,
          `Missing Concepts: ${missing}`,
          `Negative Signals: ${q.negativeSignals.length > 0 ? q.negativeSignals.join(", ") : "None"}`,
          ...(q.deliveryMetrics
            ? [
                `Delivery Confidence: ${q.deliveryMetrics.confidence}`,
                `Speech Time: ${q.deliveryMetrics.speechSeconds.toFixed(1)}s`,
              ]
            : []),
        ].join("\n");
      })
      .join("\n\n");

    const text = [
      `Interview Results`,
      `Candidate Name: ${session?.candidate?.name || "Candidate"}`,
      `Overall Score: ${result.overallScore.toFixed(1)}/10`,
      `Recommendation: ${recommendationLabel}`,
      ``,
      `Why this score?`,
      result.summary_explanation || result.explanation || "Evaluation based on communication, teaching clarity, and engagement.",
      ``,
      `Strengths`,
      ...(result.strengths.length ? result.strengths.map((s) => `- ${s}`) : ["- None captured"]),
      ``,
      `Areas to Improve`,
      ...(result.improvements.length ? result.improvements.map((s) => `- ${s}`) : ["- None captured"]),
      ``,
      `Per-question Evaluation`,
      questionSummary || "Per-question evaluation is not available for this session.",
      ``,
      `Delivery Insights`,
      `- Avg Words: ${result.deliveryInsights?.avg_words?.toFixed?.(1) ?? "0.0"}`,
      `- Avg Response Time: ${result.deliveryInsights?.avg_response_time?.toFixed?.(1) ?? "0.0"} sec`,
      `- Total Speech Duration: ${result.deliveryInsights?.total_speech_duration?.toFixed?.(1) ?? "0.0"} sec`,
      `- Confidence: ${result.deliveryInsights?.confidence ?? "N/A"}`,
      `- Confidence Score: ${result.deliveryInsights?.confidence_score?.toFixed?.(1) ?? "0.0"}/10`,
      ``,
      `Interview Transcript`,
      transcriptLines.join("\n") || "Transcript not available.",
    ].join("\n");

    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `interview-summary-${params.sessionId}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <main className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto px-4 py-10 space-y-6">
        <Card className="rounded-3xl shadow-xl border border-purple-200 bg-white backdrop-blur-sm overflow-hidden animate-fade-up transition-all duration-300 ease-in-out hover:shadow-md hover:border-purple-200  ">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-2xl flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-accent" />
                  Interview Results
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Candidate Name: <span className="font-medium">{session?.candidate?.name || "Candidate"}</span>
                </p>
              </div>
              <Button onClick={downloadSummary} variant="outline" className="rounded-xl border-accent/40 bg-white hover:-translate-y-0.5 transition-transform">
                <Download className="h-4 w-4 mr-2" />
                Download Summary (.txt)
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid lg:grid-cols-2 gap-8">
              {/* Left side - Overall Score and Pie Chart */}
              <div className="flex flex-col">
                <div className="flex items-center justify-center gap-8 mb-6">
                  {/* Overall Score */}
                  <div className="flex flex-col bg-white rounded-xl p-3">
                    <p className="text-xs font-bold text-muted-foreground mb-2 uppercase tracking-wide ">Overall Score</p>
                    <div className="flex items-end gap-3">
                      <p className={`text-4xl font-bold ${overallColor.text}`}>{result.overallScore.toFixed(1)}/10</p>
                      <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-xs font-medium mb-1">
                        {recommendationLabel}
                      </span>
                    </div>
                    <div className="w-48 bg-muted rounded-full h-2 mt-3 overflow-hidden">
                      <div className={`h-full ${overallColor.bar}`} style={{ width: `${result.overallScore * 10}%` }} />
                    </div>
                  </div>

                  {/* Dimensions Pie Chart */}
                  <div className="relative w-40 h-40 shrink-0 overflow-hidden bg-white rounded-xl p-1">
                    <svg viewBox="0 0 280 280" className="w-40 h-40">
                      {(() => {
                        const colorMap: Record<DimensionKey, string> = {
                          clarity: "#10b981",
                          fluency: "#8b5cf6",
                          simplicity: "#f59e0b",
                          patience: "#ec4899",
                          engagement: "#3b82f6",
                        };

                        const centerX = 140;
                        const centerY = 140;
                        const baseRadius = 30;
                        const ringWidth = 22;

                        return (
                          <>
                            {[...dimensionEntries].reverse().map((d, idx) => {
                              const radius = baseRadius + (idx * ringWidth);
                              const isActive = activeDimension === d.key;
                              const activeRadius = isActive ? radius + 4 : radius;
                              const circumference = 2 * Math.PI * activeRadius;
                              const percentage = Math.min(d.value / 10, 1);
                              const strokeDashoffset = circumference * (1 - percentage);
                              const color = colorMap[d.key];

                              return (
                                <g key={d.key}>
                                  <circle
                                    cx={centerX}
                                    cy={centerY}
                                    r={radius}
                                    fill="none"
                                    stroke="#e5e7eb"
                                    strokeWidth={ringWidth - 2}
                                  />
                                  <circle
                                    cx={centerX}
                                    cy={centerY}
                                    r={activeRadius}
                                    fill="none"
                                    stroke={color}
                                    strokeWidth={isActive ? ringWidth : ringWidth - 2}
                                    strokeDasharray={circumference}
                                    strokeDashoffset={strokeDashoffset}
                                    strokeLinecap="round"
                                    className="cursor-pointer"
                                    onMouseEnter={() => {
                                      setActiveDimension(d.key);
                                      setChartTooltip({
                                        x: 140,
                                        y: 56,
                                        label: d.label,
                                        value: d.value,
                                      });
                                    }}
                                    onMouseLeave={() => {
                                      setActiveDimension(null);
                                      setChartTooltip(null);
                                    }}
                                    onMouseMove={(event) => {
                                      const rect = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
                                      if (!rect) return;
                                      const rawX = event.clientX - rect.left;
                                      const rawY = event.clientY - rect.top;
                                      const x = Math.max(65, Math.min(rawX, rect.width - 65));
                                      const y = Math.max(18, Math.min(rawY - 16, rect.height - 18));
                                      setChartTooltip({
                                        x,
                                        y,
                                        label: d.label,
                                        value: d.value,
                                      });
                                    }}
                                    style={{ transition: "stroke-dashoffset 0.6s ease, r 0.2s ease, stroke-width 0.2s ease" }}
                                  />
                                </g>
                              );
                            })}
                          </>
                        );
                      })()}
                    </svg>
                    {chartTooltip && (
                      <div
                        className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg bg-gray-900 px-2.5 py-1.5 text-xs text-white shadow-lg"
                        style={{ left: chartTooltip.x, top: chartTooltip.y }}
                      >
                        {chartTooltip.label}: {chartTooltip.value.toFixed(1)} / 10
                      </div>
                    )}
                  </div>
                </div>

                {/* Labels below */}
                <div className="grid grid-cols-3 gap-3 text-sm">
                  {(() => {
                    const colorMap: Record<DimensionKey, string> = {
                      clarity: "#10b981",
                      fluency: "#8b5cf6",
                      simplicity: "#f59e0b",
                      patience: "#ec4899",
                      engagement: "#3b82f6",
                    };

                    return dimensionEntries.map((d) => (
                      <div key={d.key} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div
                            className="h-3 w-3 rounded-full shrink-0"
                            style={{ backgroundColor: colorMap[d.key] }}
                          />
                          <span className="text-foreground">{d.label}</span>
                        </div>
                        <span className="text-sm text-purple-700 font-medium">{d.value.toFixed(1)}/10</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>

              {/* Right side - Performance Trend */}
              <div className="flex flex-col justify-center">
                <p className="text-sm font-semibold text-foreground mb-3">Performance Trend by Question</p>
                {result.questions.length > 0 ? (
                  <div className="rounded-xl border border-border bg-white p-3">
                    <svg viewBox="0 0 560 170" className="w-full" style={{ minHeight: "200px" }}>
                      {[0, 2.5, 5, 7.5, 10].map((mark, idx) => {
                        const y = 150 - (mark / 10) * 130;
                        return (
                          <g key={idx}>
                            <line x1="20" y1={y} x2="540" y2={y} stroke="#dbe3ee" strokeDasharray="4 4" />
                            <text x="6" y={y + 4} fontSize="10" fill="#64748b">{mark}</text>
                          </g>
                        );
                      })}
                      {trendPath && <path d={trendPath} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />}
                      {questionTrendPoints.map((p, idx) => (
                        <g key={idx}>
                          <circle cx={p.x} cy={p.y} r="4.5" fill="#1d4ed8" />
                          <text x={p.x - 6} y={164} fontSize="10" fill="#475569">Q{idx + 1}</text>
                        </g>
                      ))}
                    </svg>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No question-wise trend available.</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid lg:grid-cols-2 gap-6 animate-fade-up-delayed-2">
          <Card className="rounded-2xl shadow-md bg-white border border-purple-200 transition-all duration-300 ease-in-out hover:bg-purple-100 hover:shadow-md hover:border-purple-200 hover:-translate-y-1 hover:scale-[1.01]">
            <CardHeader>
              <CardTitle className="text-lg">Why this score?</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-foreground whitespace-pre-line">
                {result.summary_explanation || result.explanation || "Evaluation based on communication, teaching clarity, and engagement."}
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-md bg-white border border-purple-200 transition-all duration-300 ease-in-out hover:bg-purple-100 hover:shadow-md hover:border-purple-200 hover:-translate-y-1 hover:scale-[1.01]">
            <CardHeader>
              <CardTitle className="text-lg">What happens next?</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-3">
                <Mail className="h-5 w-5 text-primary mt-0.5" />
                <p className="text-foreground text-sm">
                  Our team will review your interview and send an update within <span className="font-semibold">2 business days</span>.
                </p>
              </div>
              <Button onClick={() => router.push("/")} className="w-full sm:w-auto">
                Return Home
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-6 animate-fade-up-delayed-2">
          <Card className="rounded-2xl shadow-md bg-white border border-purple-200 transition-all duration-300 ease-in-out hover:bg-purple-100 hover:shadow-md hover:border-purple-200 hover:-translate-y-1 hover:scale-[1.01]">
            <CardHeader>
              <CardTitle className="text-lg">Strengths</CardTitle>
            </CardHeader>
            <CardContent>
              {result.strengths.length > 0 ? (
                <ul className="space-y-2">
                  {result.strengths.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No strengths were captured for this run.</p>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl shadow-md bg-white border border-purple-200 transition-all duration-300 ease-in-out hover:bg-purple-100 hover:shadow-md hover:border-purple-200 hover:-translate-y-1 hover:scale-[1.01]">
            <CardHeader>
              <CardTitle className="text-lg">Areas to Improve</CardTitle>
            </CardHeader>
            <CardContent>
              {result.improvements.length > 0 ? (
                <ul className="space-y-2">
                  {result.improvements.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm text-foreground">
                      <XCircle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No specific improvement points were captured for this run.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="rounded-2xl shadow-md bg-white border border-purple-200 animate-fade-up-delayed-3 transition-all duration-300 ease-in-out hover:bg-purple-100 hover:shadow-md hover:border-purple-200 hover:-translate-y-1 hover:scale-[1.01]">
          <CardHeader>
            <CardTitle className="text-lg">Per-question Evaluation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {result.questions.length > 0 ? (
              <>
                <div className="flex items-center justify-between mb-4">
                  <Button
                    onClick={() => setCurrentQuestionIdx(Math.max(0, currentQuestionIdx - 1))}
                    disabled={currentQuestionIdx === 0}
                    variant="outline"
                    className="rounded-lg bg-white hover:bg-purple-100"
                  >
                    <ArrowRight className="h-4 w-4 rotate-180 mr-2" />
                    Previous
                  </Button>
                  <span className="text-sm text-muted-foreground font-medium">
                    Question {currentQuestionIdx + 1} of {result.questions.length}
                  </span>
                  <Button
                    onClick={() => setCurrentQuestionIdx(Math.min(result.questions.length - 1, currentQuestionIdx + 1))}
                    disabled={currentQuestionIdx === result.questions.length - 1}
                    variant="outline"
                    className="rounded-lg bg-white hover:bg-purple-100"
                  >
                    Next
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>

                {(() => {
                  const item = result.questions[currentQuestionIdx];
                  return (
                    <div className="bg-white rounded-2xl shadow-md p-5 border border-purple-200">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <p className="font-medium text-foreground max-w-3xl">{item.question}</p>
                        <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-xs font-medium">
                          {scoreBand(item.score)}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-gray-200 rounded-full mt-2">
                        <div
                          className="h-2 bg-purple-500 rounded-full transition-all duration-500"
                          style={{ width: `${item.score * 10}%` }}
                        />
                      </div>
                      <p className="text-sm text-purple-700 font-bold mt-1">{Math.round(item.score)}/10</p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        <span className="font-medium">Answer:</span> {item.answer}
                      </p>
                      <p className="mt-2 text-sm text-foreground">
                        <span className="font-medium">Feedback:</span> {item.feedback}
                      </p>
                      {item.strengthSignals.length > 0 && (
                        <div className="mt-4 rounded-xl p-4 shadow-sm bg-emerald-50 border border-emerald-200 hover:shadow-md transition">
                          <p className="text-xs uppercase tracking-wide font-semibold text-emerald-700 mb-2">Strength Signals</p>
                          <ul className="space-y-1">
                            {item.strengthSignals.map((signal, signalIdx) => (
                              <li key={signalIdx} className="text-sm text-emerald-800 flex items-start gap-2">
                                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600" />
                                <span>{signal}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="rounded-xl p-4 shadow-sm bg-green-50 border border-green-200 hover:shadow-md transition">
                          <p className="text-xs uppercase tracking-wide font-semibold text-green-600 mb-2 flex items-center gap-1">
                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                            Relevant Keywords
                          </p>
                          {item.relevantKeywords.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {item.relevantKeywords.map((keyword, keyIdx) => (
                                <span key={keyIdx} className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                                  {keyword}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-green-700">No relevant keywords detected.</p>
                          )}
                        </div>

                        <div className="rounded-xl p-4 shadow-sm bg-yellow-50 border border-yellow-200 hover:shadow-md transition">
                          <p className="text-xs uppercase tracking-wide font-semibold text-yellow-600 mb-2 flex items-center gap-1">
                            <AlertTriangle className="h-4 w-4 text-yellow-500" />
                            Irrelevant Keywords
                          </p>
                          {item.irrelevantKeywords.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {item.irrelevantKeywords.map((keyword, keyIdx) => (
                                <span key={keyIdx} className="px-2 py-1 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700">
                                  {keyword}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-yellow-700">No irrelevant keywords found.</p>
                          )}
                        </div>

                        <div className="rounded-xl p-4 shadow-sm bg-red-50 border border-red-200 hover:shadow-md transition">
                          <p className="text-xs uppercase tracking-wide font-semibold text-red-600 mb-2 flex items-center gap-1">
                            <XCircle className="h-4 w-4 text-red-500" />
                            Missing Concepts
                          </p>
                          {item.missingConcepts.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {item.missingConcepts.map((concept, conceptIdx) => (
                                <span key={conceptIdx} className="px-2 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
                                  {concept}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-red-700">No missing concepts detected.</p>
                          )}
                        </div>
                      </div>
                      {item.negativeSignals.length > 0 && (
                        <div className="mt-4 rounded-xl p-4 shadow-sm bg-red-50 border border-red-200 hover:shadow-md transition">
                          <p className="text-xs uppercase tracking-wide font-semibold text-red-600 mb-2">Negative Signals</p>
                          <ul className="space-y-1">
                            {item.negativeSignals.map((signal, signalIdx) => (
                              <li key={signalIdx} className="text-sm text-red-700 flex items-start gap-2">
                                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-red-500" />
                                <span>{signal}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {item.deliveryMetrics && (
                        <div className="mt-4 rounded-xl p-4 shadow-sm border border-blue-200 bg-blue-50 hover:shadow-md transition">
                          <p className="text-xs uppercase tracking-wide font-semibold text-blue-600 mb-2">Delivery Insights</p>
                          <div className="grid sm:grid-cols-2 gap-2 text-sm text-blue-700">
                            <p><span className="text-blue-600">Confidence:</span> <span className="font-medium capitalize">{item.deliveryMetrics.confidence}</span></p>
                            <p><span className="text-blue-600">Speech Time:</span> <span className="font-medium">{item.deliveryMetrics.speechSeconds.toFixed(1)}s</span></p>
                          </div>
                        </div>
                      )}
                      {item.expectedKeywords.length > 0 && (
                        <div className="mt-4 rounded-xl p-4 shadow-sm border border-gray-200 bg-gray-50 hover:shadow-md transition">
                          <p className="text-xs uppercase tracking-wide font-semibold text-gray-600 mb-2">Expected Concepts (Contextual)</p>
                          <div className="flex flex-wrap gap-2">
                            {item.expectedKeywords.map((keyword, keyIdx) => (
                              <span key={keyIdx} className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                                {keyword}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Per-question evaluation is not available for this session.</p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl shadow-md bg-white border border-purple-200 animate-fade-up-delayed-3 transition-all duration-300 ease-in-out hover:bg-purple-100 hover:shadow-md hover:border-purple-200 hover:-translate-y-1 hover:scale-[1.01]">
          <CardHeader>
            <CardTitle className="text-lg">Interview Transcript</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="max-h-96 overflow-y-auto rounded-xl border border-border p-4 bg-white space-y-3">
              {Array.isArray(session?.transcript) && session.transcript.length > 0 ? (
                session.transcript.map((entry: any, i: number) => (
                  <div key={i} className={`flex items-end gap-2 ${entry.role === "ai" ? "justify-start" : "justify-end"}`}>
                    {entry.role === "ai" && (
                      <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2 break-words overflow-hidden text-sm shadow-sm ${
                        entry.role === "ai"
                          ? "mr-auto bg-slate-800 text-white rounded-bl-md"
                          : "ml-auto bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-br-md [&_*]:text-white"
                      }`}
                    >
                      <p className="mb-1 text-xs text-white/70">{entry.role === "ai" ? "Interviewer" : "You"}</p>
                      <p className="text-white leading-relaxed">{entry.content}</p>
                    </div>
                    {entry.role === "candidate" && (
                      <div className="h-8 w-8 rounded-full bg-green-100 text-green-600 flex items-center justify-center shrink-0">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Transcript not available.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
      <style jsx>{`
        .animate-fade-up {
          animation: fadeUp 0.5s ease-out both;
        }
        .animate-fade-up-delayed {
          animation: fadeUp 0.6s ease-out 0.08s both;
        }
        .animate-fade-up-delayed-2 {
          animation: fadeUp 0.65s ease-out 0.16s both;
        }
        .animate-fade-up-delayed-3 {
          animation: fadeUp 0.7s ease-out 0.24s both;
        }
        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translateY(12px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </main>
  );
}


