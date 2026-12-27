import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { isValidUuid } from "@/lib/format";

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
    return NextResponse.json({ error: "Invalid prompt ID" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const updates: Record<string, string> = {};

  if (typeof body.title === "string" && body.title.trim()) {
    updates.title = body.title.trim().slice(0, 80);
  }
  if (typeof body.prompt === "string" && body.prompt.trim()) {
    updates.prompt = body.prompt.trim().slice(0, 4000);
  }
  if (typeof body.category === "string" && body.category.trim()) {
    updates.category = body.category.trim().slice(0, 40);
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("saved_prompts")
    .update(updates)
    .eq("id", id)
    .eq("user_id", auth.id)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Saved prompt not found" },
      { status: error ? 500 : 404 }
    );
  }

  return NextResponse.json({ prompt: data });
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
    return NextResponse.json({ error: "Invalid prompt ID" }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("saved_prompts")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
