import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/constants";

export async function GET() {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await auth.supabase
    .from("vaults")
    .select("*")
    .eq("user_id", auth.id)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ vaults: data ?? [] });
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
      : "";
  const description =
    typeof body.description === "string" && body.description.trim()
      ? body.description.trim().slice(0, 240)
      : null;

  if (!name) {
    return NextResponse.json(
      { error: "Vault name is required." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("vaults")
    .insert({
      user_id: auth.id,
      name,
      description,
      is_default: false,
      widget_title: name,
      widget_greeting: `Ask me anything from ${name}.`,
      widget_system_prompt: DEFAULT_SYSTEM_PROMPT,
      widget_brand_label: true,
      require_email_gate: false,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ vault: data }, { status: 201 });
}
