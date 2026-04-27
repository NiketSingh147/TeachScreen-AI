"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getScoreBand } from "@/lib/utils";
import { CheckCircle, Loader2, Sparkles, Mail, ArrowRight, PartyPopper } from "lucide-react";

export default function ResultsPage({
  params,
}: {
  params: { sessionId: string };
}) {
  const router = useRouter();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showConfetti, setShowConfetti] = useState(false);

  useEffect(() => {
    async function fetchSession() {
      try {
        const res = await fetch(`/api/sessions/${params.sessionId}`);
        if (!res.ok) throw new Error("Session not found");
        const data = await res.json();
        setSession(data);
        setLoading(false);
        setTimeout(() => setShowConfetti(true), 500);
      } catch (err) {
        router.push("/");
      }
    }
    fetchSession();
  }, [params.sessionId, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gradient-mesh">
        <div className="text-center animate-fade-in-up">
          <div className="relative">
            <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
            <div className="absolute inset-0 h-12 w-12 rounded-full animate-ripple bg-primary/20 mx-auto" />
          </div>
          <p className="mt-4 text-gray-600">Loading your results...</p>
        </div>
      </div>
    );
  }

  const assessment = session?.assessment?.[0] || session?.assessment;
  const scoreBand = assessment ? getScoreBand(assessment.overall_score) : null;

  const getBandConfig = (band: string | null) => {
    switch (band) {
      case "Excellent":
        return {
          gradient: "from-green-500 to-emerald-500",
          bg: "bg-green-50",
          text: "text-green-600",
          message: "Outstanding performance! You demonstrated excellent teaching potential.",
          icon: PartyPopper,
        };
      case "Good":
        return {
          gradient: "from-blue-500 to-indigo-500",
          bg: "bg-blue-50",
          text: "text-blue-600",
          message: "Great job! You showed solid teaching skills and communication.",
          icon: Sparkles,
        };
      default:
        return {
          gradient: "from-amber-500 to-orange-500",
          bg: "bg-amber-50",
          text: "text-amber-600",
          message: "Thank you for completing the interview. We'll review your responses carefully.",
          icon: CheckCircle,
        };
    }
  };

  const bandConfig = getBandConfig(scoreBand);
  const BandIcon = bandConfig.icon;

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 gradient-mesh overflow-hidden">
      {/* Decorative elements */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-green-200/30 rounded-full blur-3xl animate-float" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-primary/10 rounded-full blur-3xl animate-float" style={{ animationDelay: "1s" }} />
      </div>

      <div className="relative container mx-auto px-4 py-12 max-w-2xl">
        <Card className="text-center shadow-xl border-0 bg-white/80 backdrop-blur-sm animate-scale-in overflow-hidden">
          {/* Success header */}
          <div className={`bg-gradient-to-r ${bandConfig.gradient} p-8`}>
            <div className={`mx-auto mb-4 p-4 bg-white/20 backdrop-blur-sm rounded-full w-fit ${showConfetti ? "animate-bounce-subtle" : ""}`}>
              <BandIcon className="h-12 w-12 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-white mb-2">Interview Complete!</h1>
            <p className="text-white/90">
              Great job, {session?.candidate?.name}!
            </p>
          </div>

          <CardContent className="p-8 space-y-6">
            {scoreBand && (
              <div className={`p-6 ${bandConfig.bg} rounded-2xl animate-fade-in-up`}>
                <p className="text-sm text-gray-500 mb-2">Your Performance</p>
                <p className={`text-4xl font-bold ${bandConfig.text} mb-2`}>
                  {scoreBand}
                </p>
                <p className="text-sm text-gray-600">{bandConfig.message}</p>
              </div>
            )}

            <div className="p-6 bg-gradient-to-br from-primary/5 to-blue-50 rounded-2xl border border-primary/10 animate-fade-in-up stagger-1">
              <div className="flex items-center justify-center gap-2 mb-3">
                <Mail className="h-5 w-5 text-primary" />
                <p className="text-primary font-semibold">What happens next?</p>
              </div>
              <p className="text-gray-600">
                Our team will review your interview and get back to you within 
                <span className="font-semibold text-gray-800"> 2 business days</span>.
                Keep an eye on your email for updates!
              </p>
            </div>

            <div className="pt-4 animate-fade-in-up stagger-2">
              <Button 
                onClick={() => router.push("/")}
                className="gradient-primary text-white px-8 py-6 rounded-xl shadow-lg hover:shadow-xl transition-all group"
              >
                Return Home
                <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </Button>
            </div>

            <p className="text-xs text-gray-400 pt-4">
              Session ID: {params.sessionId}
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
