import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";

export async function GET() {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await auth.supabase
    .from("profiles")
    .select(
      "id, email, full_name, plan, messages_used, message_limit, is_admin, widget_title, widget_greeting, widget_system_prompt, widget_brand_label, quota_reset_at, created_at, updated_at"
    )
    .eq("id", auth.id)
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Profile not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ profile: data });
}

export async function PATCH(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));

  // Fetch plan so non-Pro accounts cannot disable white-label branding
  const { data: current } = await auth.supabase
    .from("profiles")
    .select("plan")
    .eq("id", auth.id)
    .single();

  const updates: Record<string, string | boolean | null> = {};

  if (typeof body.full_name === "string") {
    updates.full_name = body.full_name.trim().slice(0, 100) || null;
  }
  if (typeof body.widget_title === "string" && body.widget_title.trim()) {
    updates.widget_title = body.widget_title.trim().slice(0, 80);
  }
  if (typeof body.widget_greeting === "string" && body.widget_greeting.trim()) {
    updates.widget_greeting = body.widget_greeting.trim().slice(0, 300);
  }
  if (
    typeof body.widget_system_prompt === "string" &&
    body.widget_system_prompt.trim()
  ) {
    updates.widget_system_prompt = body.widget_system_prompt.trim().slice(0, 4000);
  }
  if (typeof body.widget_brand_label === "boolean") {
    updates.widget_brand_label =
      current?.plan === "pro" ? body.widget_brand_label : true;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("profiles")
    .update(updates)
    .eq("id", auth.id)
    .select(
      "id, email, full_name, plan, messages_used, message_limit, is_admin, widget_title, widget_greeting, widget_system_prompt, widget_brand_label, quota_reset_at, created_at, updated_at"
    )
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to update profile" },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: data });
}
