"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { formatDuration } from "@/lib/utils";
import { ArrowLeft, User, Mail, Phone, MapPin, Calendar, Clock, Star, AlertTriangle, Loader2 } from "lucide-react";

export default function CandidateDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");

  useEffect(() => {
    fetchSession();
  }, [params.id]);

  async function fetchSession() {
    const res = await fetch(`/api/admin/candidates/${params.id}`);
    if (!res.ok) {
      router.push("/admin");
      return;
    }
    const data = await res.json();
    setSession(data);
    setLoading(false);
  }

  async function handleAction(action: string) {
    await fetch(`/api/admin/candidates/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    fetchSession();
  }

  async function handleAddNote() {
    if (!note.trim()) return;
    await fetch(`/api/admin/candidates/${params.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    });
    setNote("");
    fetchSession();
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const assessment = Array.isArray(session?.assessment) ? session.assessment[0] : session?.assessment;
  const dimensions = assessment?.dimensions || {};

  const dimensionLabels: Record<string, string> = {
    clarity: "Communication Clarity",
    warmth: "Warmth & Empathy",
    simplification: "Ability to Simplify",
    patience: "Patience",
    fluency: "English Fluency",
    engagement: "Engagement Strategies",
  };

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <Link href="/admin" className="inline-flex items-center text-gray-600 hover:text-primary mb-2">
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back to Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-primary">{session?.candidate?.name}</h1>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="grid md:grid-cols-3 gap-6">
          {/* Candidate Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Candidate Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2 text-gray-600">
                <User className="h-4 w-4" />
                {session?.candidate?.name}
              </div>
              <div className="flex items-center gap-2 text-gray-600">
                <Mail className="h-4 w-4" />
                {session?.candidate?.email}
              </div>
              <div className="flex items-center gap-2 text-gray-600">
                <Phone className="h-4 w-4" />
                {session?.candidate?.phone}
              </div>
              <div className="flex items-center gap-2 text-gray-600">
                <MapPin className="h-4 w-4" />
                {session?.candidate?.city}
              </div>
              <div className="flex items-center gap-2 text-gray-600">
                <Calendar className="h-4 w-4" />
                {new Date(session?.created_at).toLocaleDateString()}
              </div>
              <div className="flex items-center gap-2 text-gray-600">
                <Clock className="h-4 w-4" />
                {session?.duration_seconds ? formatDuration(session.duration_seconds) : "N/A"}
              </div>
            </CardContent>
          </Card>

          {/* Overall Score */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Overall Assessment</CardTitle>
            </CardHeader>
            <CardContent>
              {assessment ? (
                <div className="text-center">
                  <div className="text-5xl font-bold text-primary mb-2">
                    {assessment.overall_score?.toFixed(1)}
                  </div>
                  <Badge
                    variant={
                      assessment.recommendation === "ADVANCE" ? "success" :
                      assessment.recommendation === "HOLD" ? "warning" : "danger"
                    }
                    className="text-lg px-4 py-1"
                  >
                    {assessment.recommendation}
                  </Badge>
                  <p className="mt-4 text-gray-600 text-sm">{assessment.summary}</p>
                </div>
              ) : (
                <p className="text-center text-gray-500">Assessment pending</p>
              )}
            </CardContent>
          </Card>

          {/* Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                className="w-full"
                variant="default"
                onClick={() => handleAction("advance")}
              >
                Advance to Next Round
              </Button>
              <Button
                className="w-full"
                variant="outline"
                onClick={() => handleAction("hold")}
              >
                Hold for Review
              </Button>
              <Button
                className="w-full"
                variant="destructive"
                onClick={() => handleAction("reject")}
              >
                Reject
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Dimension Scores */}
        {assessment && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Dimension Scores</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 gap-6">
                {Object.entries(dimensions).map(([key, dim]: [string, any]) => (
                  <div key={key} className="space-y-2">
                    <div className="flex justify-between">
                      <span className="font-medium">{dimensionLabels[key] || key}</span>
                      <span className="font-bold">{dim.score}/10</span>
                    </div>
                    <Progress value={dim.score * 10} className="h-2" />
                    {dim.evidence && (
                      <p className="text-sm text-gray-500 italic">"{dim.evidence}"</p>
                    )}
                    {dim.notes && (
                      <p className="text-sm text-gray-600">{dim.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Strengths & Concerns */}
        {assessment && (
          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Star className="h-5 w-5 text-accent" />
                  Strengths
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {assessment.strengths?.map((s: string, i: number) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-green-500">✓</span>
                      {s}
                    </li>
                  ))}
                </ul>
                {assessment.standout_moment && (
                  <div className="mt-4 p-3 bg-accent/10 rounded-lg">
                    <p className="text-sm font-medium text-accent">Standout Moment</p>
                    <p className="text-sm">{assessment.standout_moment}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-500" />
                  Concerns
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {assessment.concerns?.map((c: string, i: number) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-yellow-500">!</span>
                      {c}
                    </li>
                  ))}
                </ul>
                {assessment.red_flags?.length > 0 && (
                  <div className="mt-4 p-3 bg-red-50 rounded-lg">
                    <p className="text-sm font-medium text-red-600">Red Flags</p>
                    <ul className="text-sm text-red-700">
                      {assessment.red_flags.map((f: string, i: number) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Transcript */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Interview Transcript</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4 max-h-96 overflow-y-auto">
              {session?.transcript?.map((entry: any, i: number) => (
                <div
                  key={i}
                  className={`flex ${entry.role === "ai" ? "justify-start" : "justify-end"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg px-4 py-2 ${
                      entry.role === "ai"
                        ? "bg-primary text-white"
                        : "bg-accent text-white"
                    }`}
                  >
                    <p className="text-xs opacity-70 mb-1">
                      {entry.role === "ai" ? "Interviewer" : "Candidate"}
                    </p>
                    {entry.content}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Notes */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Admin Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {session?.admin_notes?.map((n: any) => (
                <div key={n.id} className="p-3 bg-gray-50 rounded-lg">
                  <p className="text-sm">{n.note}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
              <div className="flex gap-2">
                <input
                  type="text"
                  className="flex-1 px-3 py-2 border rounded-md"
                  placeholder="Add a note..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button onClick={handleAddNote}>Add Note</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
