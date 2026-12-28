import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { KNOWLEDGE_GAP_THRESHOLD } from "@/lib/ai";
import { isValidUuid } from "@/lib/format";
import type { VaultAnalytics, VaultLead, VaultQueryLog } from "@/types/database";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: vaultId } = await context.params;
  if (!isValidUuid(vaultId)) {
    return NextResponse.json({ error: "Invalid vault ID" }, { status: 400 });
  }

  const { data: vault } = await auth.supabase
    .from("vaults")
    .select("id")
    .eq("id", vaultId)
    .eq("user_id", auth.id)
    .single();

  if (!vault) {
    return NextResponse.json({ error: "Vault not found" }, { status: 404 });
  }

  const [logsRes, leadsRes] = await Promise.all([
    auth.supabase
      .from("vault_query_logs")
      .select("*")
      .eq("vault_id", vaultId)
      .eq("user_id", auth.id)
      .order("created_at", { ascending: false })
      .limit(500),
    auth.supabase
      .from("vault_leads")
      .select("*")
      .eq("vault_id", vaultId)
      .eq("user_id", auth.id)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const logs = (logsRes.data ?? []) as VaultQueryLog[];
  const leads = (leadsRes.data ?? []) as VaultLead[];

  const totalEmbedMessages = logs.filter((l) => l.source === "embed").length;
  const totalApiQueries = logs.filter((l) => l.source === "api").length;

  // Group normalized visitor/API questions to surface top questions
  const questionStats = new Map<
    string,
    { sample: string; count: number; simSum: number; simCount: number }
  >();

  for (const log of logs) {
    if (log.source === "dashboard") continue;
    const key = log.query.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key) continue;
    const entry = questionStats.get(key) ?? {
      sample: log.query.trim(),
      count: 0,
      simSum: 0,
      simCount: 0,
    };
    entry.count += 1;
    if (typeof log.top_similarity === "number") {
      entry.simSum += log.top_similarity;
      entry.simCount += 1;
    }
    questionStats.set(key, entry);
  }

  const topQuestions = [...questionStats.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((entry) => ({
      query: entry.sample,
      count: entry.count,
      avgSimilarity:
        entry.simCount > 0 ? Number((entry.simSum / entry.simCount).toFixed(3)) : null,
    }));

  const knowledgeGaps = logs
    .filter(
      (l) =>
        l.top_similarity === null ||
        l.top_similarity < KNOWLEDGE_GAP_THRESHOLD
    )
    .slice(0, 30)
    .map((l) => ({
      id: l.id,
      query: l.query,
      top_similarity: l.top_similarity,
      source: l.source,
      visitor_email: l.visitor_email,
      created_at: l.created_at,
    }));

  const analytics: VaultAnalytics = {
    totalEmbedMessages,
    totalApiQueries,
    totalLeads: leads.length,
    knowledgeGapCount: knowledgeGaps.length,
    topQuestions,
    knowledgeGaps,
    leads,
  };

  return NextResponse.json({ analytics });
}
