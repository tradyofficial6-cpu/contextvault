import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";
import { checkRateLimit } from "@/lib/rate-limit";
import { isValidUuid } from "@/lib/format";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Lead capture requires SUPABASE_SECRET_KEY to be configured on the server.",
      },
      { status: 503 }
    );
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "unknown";

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const vaultId = typeof body.vaultId === "string" ? body.vaultId.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const sessionId =
    typeof body.sessionId === "string" && body.sessionId.trim()
      ? body.sessionId.trim().slice(0, 80)
      : null;

  if (!isValidUuid(vaultId)) {
    return NextResponse.json({ error: "Invalid vault ID." }, { status: 400 });
  }
  if (!EMAIL_RE.test(email) || email.length > 180) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const rl = checkRateLimit(`lead:${vaultId}:${ip}`, 15, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many submissions. Please wait a moment." },
      { status: 429 }
    );
  }

  const admin = createAdminClient();
  const { data: vault } = await admin
    .from("vaults")
    .select("id, user_id")
    .eq("id", vaultId)
    .single();

  if (!vault) {
    return NextResponse.json({ error: "Vault not found." }, { status: 404 });
  }

  const { error } = await admin.from("vault_leads").insert({
    vault_id: vault.id,
    user_id: vault.user_id,
    email,
    session_id: sessionId,
  });

  // Ignore duplicate email errors gracefully so returning visitors still unlock chat
  if (error && error.code !== "23505") {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, email });
}
