import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { isValidUuid } from "@/lib/format";

export async function GET(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const vaultId = searchParams.get("vaultId");

  let query = auth.supabase
    .from("knowledge_sources")
    .select("*")
    .eq("user_id", auth.id)
    .order("created_at", { ascending: false });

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

  return NextResponse.json({ sources: data ?? [] });
}
