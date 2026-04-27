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
      .select(`*, candidate:candidates(*), assessment:assessments(*)`)
      .eq("id", params.id)
      .single();

    if (error || !session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    return NextResponse.json(session);
  } catch (error) {
    console.error("Get session error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const updates = await request.json();
    const supabase = createServiceRoleClient();

    const { data, error } = await supabase
      .from("sessions")
      .update(updates)
      .eq("id", params.id)
      .select()
      .single();

    if (error) {
      console.error("Update session error:", error);
      return NextResponse.json({ error: "Failed to update session" }, { status: 500 });
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error("Update session error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
