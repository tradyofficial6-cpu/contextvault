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
    return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
  }

  const { data: conversation, error: convError } = await auth.supabase
    .from("conversations")
    .select("*")
    .eq("id", id)
    .eq("user_id", auth.id)
    .single();

  if (convError || !conversation) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  const { data: messages, error: msgError } = await auth.supabase
    .from("messages")
    .select("*")
    .eq("conversation_id", id)
    .eq("user_id", auth.id)
    .order("created_at", { ascending: true });

  if (msgError) {
    return NextResponse.json({ error: msgError.message }, { status: 500 });
  }

  return NextResponse.json({
    conversation,
    messages: messages ?? [],
  });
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
    return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const updates: Record<string, string> = {};

  if (typeof body.title === "string" && body.title.trim()) {
    updates.title = body.title.trim().slice(0, 120);
  }
  if (typeof body.system_prompt === "string") {
    updates.system_prompt = body.system_prompt.trim().slice(0, 4000);
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("conversations")
    .update(updates)
    .eq("id", id)
    .eq("user_id", auth.id)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Conversation not found" },
      { status: error ? 500 : 404 }
    );
  }

  return NextResponse.json({ conversation: data });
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
    return NextResponse.json({ error: "Invalid conversation ID" }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("conversations")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
