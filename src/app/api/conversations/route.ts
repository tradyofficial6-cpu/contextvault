import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/constants";

export async function GET() {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await auth.supabase
    .from("conversations")
    .select("*")
    .eq("user_id", auth.id)
    .eq("is_embed", false)
    .order("updated_at", { ascending: false })
    .limit(100);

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
