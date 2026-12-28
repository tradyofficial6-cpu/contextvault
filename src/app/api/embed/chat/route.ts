import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";
import {
  buildCitations,
  buildRagSystemPrompt,
  createGroundedStream,
  embedSearchQuery,
  encodeHeaderJson,
  resolveUserChatConfig,
  vectorToPgString,
} from "@/lib/ai";
import { checkRateLimit } from "@/lib/rate-limit";
import { isValidUuid, truncateTitle } from "@/lib/format";
import type { MatchedChunk } from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "This embed widget requires SUPABASE_SECRET_KEY to be configured on the server.",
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
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const rawTargetId =
    typeof body.vaultId === "string"
      ? body.vaultId.trim()
      : typeof body.userId === "string"
        ? body.userId.trim()
        : "";

  if (!isValidUuid(rawTargetId)) {
    return NextResponse.json({ error: "Invalid assistant ID." }, { status: 400 });
  }

  const rl = checkRateLimit(`embed:${rawTargetId}:${ip}`, 20, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many messages. Please wait a moment and try again." },
      { status: 429 }
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json({ error: "Message is required." }, { status: 400 });
  }
  if (message.length > 2000) {
    return NextResponse.json(
      { error: "Message is too long (maximum 2,000 characters)." },
      { status: 400 }
    );
  }

  const visitorEmail =
    typeof body.visitorEmail === "string" && body.visitorEmail.includes("@")
      ? body.visitorEmail.trim().toLowerCase().slice(0, 180)
      : null;

  const sessionId =
    typeof body.sessionId === "string" && body.sessionId.trim()
      ? body.sessionId.trim().slice(0, 80)
      : null;
  let conversationId =
    typeof body.conversationId === "string" && isValidUuid(body.conversationId)
      ? body.conversationId
      : null;

  const admin = createAdminClient();

  // Look up vault by id first; fall back to legacy user_id default vault lookup
  let { data: vault } = await admin
    .from("vaults")
    .select("id, user_id, widget_system_prompt, widget_title, require_email_gate")
    .eq("id", rawTargetId)
    .maybeSingle();

  if (!vault) {
    const legacy = await admin
      .from("vaults")
      .select("id, user_id, widget_system_prompt, widget_title, require_email_gate")
      .eq("user_id", rawTargetId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    vault = legacy.data;
  }

  if (!vault) {
    return NextResponse.json({ error: "Vault assistant not found." }, { status: 404 });
  }

  if (vault.require_email_gate && !visitorEmail) {
    return NextResponse.json(
      { error: "Please enter your email address before starting the chat." },
      { status: 403 }
    );
  }

  const ownerId = vault.user_id;
  const vaultId = vault.id;

  // Check owner's BYOK settings — bypasses monthly free quota when active
  const chatConfig = await resolveUserChatConfig(admin, ownerId);

  if (!chatConfig.isByok) {
    const { data: quotaRows, error: quotaError } = await admin.rpc(
      "consume_message_quota",
      { p_user_id: ownerId }
    );

    if (quotaError) {
      return NextResponse.json(
        { error: "Could not verify assistant availability." },
        { status: 500 }
      );
    }

    const quota = Array.isArray(quotaRows) ? quotaRows[0] : quotaRows;
    if (!quota || !quota.allowed) {
      return NextResponse.json(
        { error: "This assistant has reached its monthly message limit." },
        { status: 429 }
      );
    }
  }

  if (conversationId) {
    const { data: existingConv } = await admin
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("vault_id", vaultId)
      .eq("is_embed", true)
      .single();

    if (!existingConv) {
      conversationId = null;
    }
  }

  if (!conversationId) {
    const { data: createdConv } = await admin
      .from("conversations")
      .insert({
        user_id: ownerId,
        vault_id: vaultId,
        title: `Embed: ${truncateTitle(message, 40)}`,
        system_prompt: vault.widget_system_prompt,
        is_embed: true,
        visitor_session_id: sessionId,
      })
      .select("id")
      .single();

    conversationId = createdConv?.id ?? null;
  }

  let matchedChunks: MatchedChunk[] = [];
  try {
    const queryEmbedding = await embedSearchQuery(message);
    const { data: matches, error: matchError } = await admin.rpc(
      "match_context",
      {
        query_embedding: vectorToPgString(queryEmbedding),
        match_threshold: 0.25,
        match_count: 5,
        p_user_id: ownerId,
        p_vault_id: vaultId,
      }
    );

    if (!matchError && Array.isArray(matches)) {
      matchedChunks = matches as MatchedChunk[];
    }
  } catch (err) {
    console.error("[ContextVault] Embed query embedding failed:", err);
  }

  const citations = buildCitations(matchedChunks);
  const topSimilarity =
    citations.length > 0
      ? Math.max(...citations.map((c) => c.similarity))
      : null;

  // Persist analytics log (powers top questions + knowledge gaps < 0.72)
  await admin.from("vault_query_logs").insert({
    vault_id: vaultId,
    user_id: ownerId,
    conversation_id: conversationId,
    source: "embed",
    query: message,
    top_similarity: topSimilarity,
    visitor_email: visitorEmail,
  });

  const publicCitations = citations.map((c) => ({
    id: c.id,
    source_id: c.source_id,
    title: c.title,
    source_type: c.source_type,
    similarity: c.similarity,
    excerpt: "",
  }));

  const ragSystemPrompt = buildRagSystemPrompt(
    vault.widget_system_prompt,
    matchedChunks
  );

  const historyRows = conversationId
    ? (
        await admin
          .from("messages")
          .select("role, content")
          .eq("conversation_id", conversationId)
          .eq("user_id", ownerId)
          .order("created_at", { ascending: false })
          .limit(10)
      ).data ?? []
    : [];

  const history: Array<{ role: "user" | "assistant"; content: string }> = [
    ...historyRows
      .reverse()
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    { role: "user", content: message },
  ];

  if (conversationId) {
    await admin.from("messages").insert({
      conversation_id: conversationId,
      user_id: ownerId,
      role: "user",
      content: message,
      sources: [],
    });
  }

  const result = createGroundedStream({
    systemPrompt: ragSystemPrompt,
    history,
    chatConfig,
    onFinish: async (finalText) => {
      if (!conversationId || !finalText.trim()) return;
      await admin.from("messages").insert({
        conversation_id: conversationId,
        user_id: ownerId,
        role: "assistant",
        content: finalText,
        sources: publicCitations,
      });
      await admin
        .from("conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", conversationId)
        .eq("user_id", ownerId);
    },
  });

  const headers: Record<string, string> = {
    "X-ContextVault-Sources": encodeHeaderJson(publicCitations),
    "Cache-Control": "no-store",
  };
  if (conversationId) {
    headers["X-ContextVault-Conversation-Id"] = conversationId;
  }

  return result.toTextStreamResponse({ headers });
}
