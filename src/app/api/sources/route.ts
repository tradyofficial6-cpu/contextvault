import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";

export async function GET() {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await auth.supabase
    .from("knowledge_sources")
    .select("*")
    .eq("user_id", auth.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ sources: data ?? [] });
}
