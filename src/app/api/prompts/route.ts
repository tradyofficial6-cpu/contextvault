import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";

export async function GET() {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await auth.supabase
    .from("saved_prompts")
    .select("*")
    .eq("user_id", auth.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ prompts: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
  const category =
    typeof body.category === "string" && body.category.trim()
      ? body.category.trim().slice(0, 40)
      : "General";

  if (!title || !prompt) {
    return NextResponse.json(
      { error: "Both title and prompt text are required." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("saved_prompts")
    .insert({
      user_id: auth.id,
      title,
      prompt,
      category,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ prompt: data }, { status: 201 });
}
