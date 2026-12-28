import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { isValidUuid } from "@/lib/format";

export async function PATCH(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid key ID" }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", auth.id)
    .select("id, user_id, name, key_prefix, last_used_at, revoked_at, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "API key not found" },
      { status: error ? 500 : 404 }
    );
  }

  return NextResponse.json({ key: data });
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
    return NextResponse.json({ error: "Invalid key ID" }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("api_keys")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
