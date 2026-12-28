import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import {
  buildCitations,
  buildRagSystemPrompt,
  createGroundedStream,
  embedSearchQuery,
  encodeHeaderJson,
  resolveUserChatConfig,
  vectorToPgString,
} from "@/lib/ai";
import { DEFAULT_SYSTEM_PROMPT } from "@/lib/constants";
import { isValidUuid, truncateTitle } from "@/lib/format";
import type { MatchedChunk } from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const incomingMessages: Array<{ role: string; content: string }> = Array.isArray(
    body.messages
  )
    ? body.messages
    : [];
  const rawMessage =
    typeof body.message === "string"
      ? body.message.trim()
      : [...incomingMessages]
          .reverse()
          .find((m) => m.role === "user" && typeof m.content === "string")
          ?.content?.trim() ?? "";

  if (!rawMessage) {
    return NextResponse.json({ error: "Message text is required." }, { status: 400 });
  }
  if (rawMessage.length > 8000) {
    return NextResponse.json(
      { error: "Message is too long (maximum 8,000 characters)." },
      { status: 400 }
    );
  }

  // Resolve target vault
  let vaultId =
    typeof body.vaultId === "string" && isValidUuid(body.vaultId)
      ? body.vaultId
      : null;

  let conversationId =
    typeof body.conversationId === "string" && isValidUuid(body.conversationId)
      ? body.conversationId
      : null;
  let systemPrompt =
    typeof body.systemPrompt === "string" && body.systemPrompt.trim()
      ? body.systemPrompt.trim().slice(0, 4000)
      : DEFAULT_SYSTEM_PROMPT;
  let currentTitle = "New Conversation";

  if (conversationId) {
    const { data: existingConv, error: convError } = await auth.supabase
      .from("conversations")
      .select("id, vault_id, title, system_prompt")
      .eq("id", conversationId)
      .eq("user_id", auth.id)
      .single();

    if (convError || !existingConv) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    }

    vaultId = existingConv.vault_id;
    currentTitle = existingConv.title;
    if (typeof body.systemPrompt !== "string" || !body.systemPrompt.trim()) {
      systemPrompt = existingConv.system_prompt;
    } else if (body.systemPrompt.trim() !== existingConv.system_prompt) {
      await auth.supabase
        .from("conversations")
        .update({ system_prompt: systemPrompt })
        .eq("id", conversationId)
        .eq("user_id", auth.id);
    }
  } else {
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

    currentTitle = truncateTitle(rawMessage, 52);
    const { data: createdConv, error: createError } = await auth.supabase
      .from("conversations")
      .insert({
        user_id: auth.id,
        vault_id: vaultId,
        title: currentTitle,
        system_prompt: systemPrompt,
        is_embed: false,
      })
      .select("id, title")
      .single();

    if (createError || !createdConv) {
      return NextResponse.json(
        { error: createError?.message ?? "Failed to create conversation." },
        { status: 500 }
      );
    }

    conversationId = createdConv.id;
  }

  // Resolve BYOK config — bypasses monthly free quota when active
  const chatConfig = await resolveUserChatConfig(auth.supabase, auth.id);
  let usageHeader: {
    messages_used: number;
    message_limit: number;
    plan: "free" | "pro";
    byok?: boolean;
  } | null = null;

  if (!chatConfig.isByok) {
    const { data: quotaRows, error: quotaError } = await auth.supabase.rpc(
      "consume_my_message_quota"
    );

    if (quotaError) {
      return NextResponse.json(
        { error: `Could not verify message quota: ${quotaError.message}` },
        { status: 500 }
      );
    }

    const quota = Array.isArray(quotaRows) ? quotaRows[0] : quotaRows;
    if (!quota || !quota.allowed) {
      return NextResponse.json(
        {
          error: `You have reached your monthly limit of ${
            quota?.message_limit ?? 50
          } AI messages. Add your own API key in Settings (BYOK) or upgrade to Pro for 2,000 messages/month.`,
          code: "QUOTA_EXCEEDED",
          usage: {
            messages_used: quota?.messages_used ?? 0,
            message_limit: quota?.message_limit ?? 50,
            plan: quota?.plan ?? "free",
          },
        },
        { status: 429 }
      );
    }

    usageHeader = {
      messages_used: quota.messages_used,
      message_limit: quota.message_limit,
      plan: quota.plan === "pro" ? "pro" : "free",
      byok: false,
    };
  } else {
    const { data: profile } = await auth.supabase
      .from("profiles")
      .select("messages_used, message_limit, plan")
      .eq("id", auth.id)
      .single();
    if (profile) {
      usageHeader = {
        messages_used: profile.messages_used,
        message_limit: profile.message_limit,
        plan: profile.plan === "pro" ? "pro" : "free",
        byok: true,
      };
    }
  }

  // Embed query and run vault-scoped pgvector match_context search (top 5 chunks)
  let matchedChunks: MatchedChunk[] = [];
  try {
    const queryEmbedding = await embedSearchQuery(rawMessage);
    const { data: matches, error: matchError } = await auth.supabase.rpc(
      "match_context",
      {
        query_embedding: vectorToPgString(queryEmbedding),
        match_threshold: 0.25,
        match_count: 5,
        p_user_id: auth.id,
        p_vault_id: vaultId,
      }
    );

    if (matchError) {
      console.error("[ContextVault] match_context RPC error:", matchError.message);
    } else if (Array.isArray(matches)) {
      matchedChunks = matches as MatchedChunk[];
    }
  } catch (err) {
    console.error("[ContextVault] Query embedding failed:", err);
  }

  const citations = buildCitations(matchedChunks);
  const topSimilarity =
    citations.length > 0
      ? Math.max(...citations.map((c) => c.similarity))
      : null;

  // Log query analytics for knowledge gaps tracking
  if (vaultId) {
    await auth.supabase.from("vault_query_logs").insert({
      vault_id: vaultId,
      user_id: auth.id,
      conversation_id: conversationId,
      source: "dashboard",
      query: rawMessage,
      top_similarity: topSimilarity,
    });
  }

  const ragSystemPrompt = buildRagSystemPrompt(systemPrompt, matchedChunks);

  const { data: historyRows } = await auth.supabase
    .from("messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .eq("user_id", auth.id)
    .order("created_at", { ascending: false })
    .limit(14);

  const history: Array<{ role: "user" | "assistant"; content: string }> = [
    ...(historyRows ?? [])
      .reverse()
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    { role: "user", content: rawMessage },
  ];

  await auth.supabase.from("messages").insert({
    conversation_id: conversationId,
    user_id: auth.id,
    role: "user",
    content: rawMessage,
    sources: [],
  });

  const nextTitle =
    currentTitle === "New Conversation" ? truncateTitle(rawMessage, 52) : currentTitle;
  await auth.supabase
    .from("conversations")
    .update({ title: nextTitle, updated_at: new Date().toISOString() })
    .eq("id", conversationId)
    .eq("user_id", auth.id);

  const result = createGroundedStream({
    systemPrompt: ragSystemPrompt,
    history,
    chatConfig,
    onFinish: async (finalText) => {
      if (!finalText.trim()) return;
      await auth.supabase.from("messages").insert({
        conversation_id: conversationId,
        user_id: auth.id,
        role: "assistant",
        content: finalText,
        sources: citations,
      });
      await auth.supabase
        .from("conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", conversationId)
        .eq("user_id", auth.id);
    },
  });

  const headers: Record<string, string> = {
    "X-ContextVault-Conversation-Id": conversationId,
    "X-ContextVault-Conversation-Title": encodeHeaderJson(nextTitle),
    "X-ContextVault-Sources": encodeHeaderJson(citations),
    "Cache-Control": "no-store",
  };
  if (usageHeader) {
    headers["X-ContextVault-Usage"] = encodeHeaderJson(usageHeader);
  }

  return result.toTextStreamResponse({ headers });
}
