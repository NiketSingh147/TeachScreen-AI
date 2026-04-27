import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createServiceRoleClient();

    const { data: session, error } = await supabase
      .from("sessions")
      .select(`
        *,
        candidate:candidates(*),
        assessment:assessments(*),
        admin_notes(*),
        admin_actions(*)
      `)
      .eq("id", params.id)
      .single();

    if (error || !session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    return NextResponse.json(session);
  } catch (error) {
    console.error("Get candidate error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { action, note, adminId } = await request.json();
    const supabase = createServiceRoleClient();

    if (action) {
      await supabase.from("admin_actions").insert({
        session_id: params.id,
        admin_id: adminId || "system",
        action,
      });
    }

    if (note) {
      await supabase.from("admin_notes").insert({
        session_id: params.id,
        admin_id: adminId || "system",
        note,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update candidate error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
