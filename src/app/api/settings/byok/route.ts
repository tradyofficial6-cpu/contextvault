import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { encryptSecret, maskApiKey } from "@/lib/crypto";
import type { ByokProvider, ByokSettingsSummary } from "@/types/database";

const VALID_PROVIDERS: ByokProvider[] = ["default", "openai", "google", "groq"];

function toSummary(row: {
  preferred_provider?: string | null;
  openai_key_hint?: string | null;
  google_key_hint?: string | null;
  groq_key_hint?: string | null;
} | null): ByokSettingsSummary {
  const preferred: ByokProvider = VALID_PROVIDERS.includes(
    row?.preferred_provider as ByokProvider
  )
    ? (row?.preferred_provider as ByokProvider)
    : "default";

  const has_openai = Boolean(row?.openai_key_hint);
  const has_google = Boolean(row?.google_key_hint);
  const has_groq = Boolean(row?.groq_key_hint);

  const byok_active =
    (preferred === "openai" && has_openai) ||
    (preferred === "google" && has_google) ||
    (preferred === "groq" && has_groq);

  return {
    preferred_provider: preferred,
    has_openai,
    has_google,
    has_groq,
    openai_key_hint: row?.openai_key_hint ?? null,
    google_key_hint: row?.google_key_hint ?? null,
    groq_key_hint: row?.groq_key_hint ?? null,
    byok_active,
  };
}

export async function GET() {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data } = await auth.supabase
    .from("user_ai_settings")
    .select("preferred_provider, openai_key_hint, google_key_hint, groq_key_hint")
    .eq("user_id", auth.id)
    .maybeSingle();

  return NextResponse.json({ settings: toSummary(data) });
}

export async function PATCH(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const { data: existing } = await auth.supabase
    .from("user_ai_settings")
    .select("*")
    .eq("user_id", auth.id)
    .maybeSingle();

  const nextRow: Record<string, string | null> = {
    user_id: auth.id,
    preferred_provider: existing?.preferred_provider ?? "default",
    openai_api_key_enc: existing?.openai_api_key_enc ?? null,
    google_api_key_enc: existing?.google_api_key_enc ?? null,
    groq_api_key_enc: existing?.groq_api_key_enc ?? null,
    openai_key_hint: existing?.openai_key_hint ?? null,
    google_key_hint: existing?.google_key_hint ?? null,
    groq_key_hint: existing?.groq_key_hint ?? null,
    updated_at: new Date().toISOString(),
  };

  try {
    if (
      typeof body.openai_api_key === "string" &&
      body.openai_api_key.trim().length > 0
    ) {
      const k = body.openai_api_key.trim();
      nextRow.openai_api_key_enc = encryptSecret(k);
      nextRow.openai_key_hint = maskApiKey(k);
    } else if (body.clear_openai === true) {
      nextRow.openai_api_key_enc = null;
      nextRow.openai_key_hint = null;
    }

    if (
      typeof body.google_api_key === "string" &&
      body.google_api_key.trim().length > 0
    ) {
      const k = body.google_api_key.trim();
      nextRow.google_api_key_enc = encryptSecret(k);
      nextRow.google_key_hint = maskApiKey(k);
    } else if (body.clear_google === true) {
      nextRow.google_api_key_enc = null;
      nextRow.google_key_hint = null;
    }

    if (
      typeof body.groq_api_key === "string" &&
      body.groq_api_key.trim().length > 0
    ) {
      const k = body.groq_api_key.trim();
      nextRow.groq_api_key_enc = encryptSecret(k);
      nextRow.groq_key_hint = maskApiKey(k);
    } else if (body.clear_groq === true) {
      nextRow.groq_api_key_enc = null;
      nextRow.groq_key_hint = null;
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to encrypt API key." },
      { status: 500 }
    );
  }

  if (
    typeof body.preferred_provider === "string" &&
    VALID_PROVIDERS.includes(body.preferred_provider as ByokProvider)
  ) {
    nextRow.preferred_provider = body.preferred_provider;
  }

  const { data, error } = await auth.supabase
    .from("user_ai_settings")
    .upsert(nextRow, { onConflict: "user_id" })
    .select("preferred_provider, openai_key_hint, google_key_hint, groq_key_hint")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: toSummary(data) });
}
