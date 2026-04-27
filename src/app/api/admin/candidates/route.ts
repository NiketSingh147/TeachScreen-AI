import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const recommendation = searchParams.get("recommendation");
    const search = searchParams.get("search");
    const minScore = searchParams.get("minScore");
    const maxScore = searchParams.get("maxScore");

    const supabase = createServiceRoleClient();

    let query = supabase
      .from("sessions")
      .select(`
        *,
        candidate:candidates(*),
        assessment:assessments(*)
      `)
      .order("created_at", { ascending: false });

    const { data, error } = await query;

    if (error) {
      console.error("Fetch candidates error:", error);
      return NextResponse.json({ error: "Failed to fetch candidates" }, { status: 500 });
    }

    // Filter in memory for complex conditions
    let filtered = data || [];

    if (recommendation) {
      filtered = filtered.filter((s) => {
        const assessment = Array.isArray(s.assessment) ? s.assessment[0] : s.assessment;
        return assessment?.recommendation === recommendation;
      });
    }

    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter((s) =>
        s.candidate?.name?.toLowerCase().includes(searchLower) ||
        s.candidate?.email?.toLowerCase().includes(searchLower)
      );
    }

    if (minScore) {
      filtered = filtered.filter((s) => {
        const assessment = Array.isArray(s.assessment) ? s.assessment[0] : s.assessment;
        return assessment?.overall_score >= parseFloat(minScore);
      });
    }

    if (maxScore) {
      filtered = filtered.filter((s) => {
        const assessment = Array.isArray(s.assessment) ? s.assessment[0] : s.assessment;
        return assessment?.overall_score <= parseFloat(maxScore);
      });
    }

    // Calculate stats
    const completed = filtered.filter((s) => s.status === "completed");
    const stats = {
      total: filtered.length,
      completed: completed.length,
      advanced: completed.filter((s) => {
        const a = Array.isArray(s.assessment) ? s.assessment[0] : s.assessment;
        return a?.recommendation === "ADVANCE";
      }).length,
      rejected: completed.filter((s) => {
        const a = Array.isArray(s.assessment) ? s.assessment[0] : s.assessment;
        return a?.recommendation === "REJECT";
      }).length,
      avgScore: completed.length > 0
        ? completed.reduce((sum, s) => {
            const a = Array.isArray(s.assessment) ? s.assessment[0] : s.assessment;
            return sum + (a?.overall_score || 0);
          }, 0) / completed.length
        : 0,
    };

    return NextResponse.json({ candidates: filtered, stats });
  } catch (error) {
    console.error("Admin candidates error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
