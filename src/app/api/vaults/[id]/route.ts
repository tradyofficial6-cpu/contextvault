import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { isValidUuid } from "@/lib/format";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid vault ID" }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("vaults")
    .select("*")
    .eq("id", id)
    .eq("user_id", auth.id)
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Vault not found" }, { status: 404 });
  }

  return NextResponse.json({ vault: data });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid vault ID" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const { data: profile } = await auth.supabase
    .from("profiles")
    .select("plan")
    .eq("id", auth.id)
    .single();

  const updates: Record<string, string | boolean | null> = {};

  if (typeof body.name === "string" && body.name.trim()) {
    updates.name = body.name.trim().slice(0, 80);
  }
  if (body.description === null || typeof body.description === "string") {
    updates.description =
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim().slice(0, 240)
        : null;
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
      profile?.plan === "pro" ? body.widget_brand_label : true;
  }
  if (typeof body.require_email_gate === "boolean") {
    updates.require_email_gate = body.require_email_gate;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("vaults")
    .update(updates)
    .eq("id", id)
    .eq("user_id", auth.id)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Vault not found" },
      { status: error ? 500 : 404 }
    );
  }

  return NextResponse.json({ vault: data });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid vault ID" }, { status: 400 });
  }

  const { count } = await auth.supabase
    .from("vaults")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.id);

  if ((count ?? 0) <= 1) {
    return NextResponse.json(
      { error: "You must keep at least one Vault in your workspace." },
      { status: 400 }
    );
  }

  const { error } = await auth.supabase
    .from("vaults")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
