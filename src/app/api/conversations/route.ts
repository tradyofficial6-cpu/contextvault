import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/constants";
import { isValidUuid } from "@/lib/format";

export async function GET(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const vaultId = searchParams.get("vaultId");

  let query = auth.supabase
    .from("conversations")
    .select("*")
    .eq("user_id", auth.id)
    .eq("is_embed", false)
    .order("updated_at", { ascending: false })
    .limit(100);

  if (vaultId) {
    if (!isValidUuid(vaultId)) {
      return NextResponse.json({ error: "Invalid vaultId" }, { status: 400 });
    }
    query = query.eq("vault_id", vaultId);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ conversations: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  let vaultId =
    typeof body.vaultId === "string" && isValidUuid(body.vaultId)
      ? body.vaultId
      : null;

  if (!vaultId) {
    const { data: defVault } = await auth.supabase
      .from("vaults")
      .select("id")
      .eq("user_id", auth.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    vaultId = defVault?.id ?? null;
  }

  if (!vaultId) {
    return NextResponse.json(
      { error: "No vault found. Create a vault first." },
      { status: 400 }
    );
  }

  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 120)
      : "New Conversation";
  const systemPrompt =
    typeof body.system_prompt === "string" && body.system_prompt.trim()
      ? body.system_prompt.trim().slice(0, 4000)
      : DEFAULT_SYSTEM_PROMPT;

  const { data, error } = await auth.supabase
    .from("conversations")
    .insert({
      user_id: auth.id,
      vault_id: vaultId,
      title,
      system_prompt: systemPrompt,
      is_embed: false,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ conversation: data }, { status: 201 });
}
