import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { generateVaultApiKey } from "@/lib/crypto";

export async function GET() {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await auth.supabase
    .from("api_keys")
    .select("id, user_id, name, key_prefix, last_used_at, revoked_at, created_at")
    .eq("user_id", auth.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ keys: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const name =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim().slice(0, 80)
      : "Production Key";

  const { plaintext, prefix, hash } = generateVaultApiKey();

  const { data, error } = await auth.supabase
    .from("api_keys")
    .insert({
      user_id: auth.id,
      name,
      key_prefix: prefix,
      key_hash: hash,
    })
    .select("id, user_id, name, key_prefix, last_used_at, revoked_at, created_at")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create API key." },
      { status: 500 }
    );
  }

  // Return plaintext key ONCE — only the SHA-256 hash is stored in Postgres
  return NextResponse.json({ key: data, secret: plaintext }, { status: 201 });
}
