import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";
import {
  buildCitations,
  buildRagSystemPrompt,
  embedSearchQuery,
  generateGroundedAnswer,
  resolveUserChatConfig,
  vectorToPgString,
} from "@/lib/ai";
import { hashApiKey } from "@/lib/crypto";
import { isValidUuid } from "@/lib/format";
import type { MatchedChunk } from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      {
        error:
          "Server requires SUPABASE_SECRET_KEY to authenticate Developer API requests.",
      },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(cv_live_[A-Za-z0-9_-]+)$/i);
  if (!match) {
    return NextResponse.json(
      {
        error:
          "Missing or invalid Authorization header. Expected: Authorization: Bearer cv_live_...",
      },
      { status: 401 }
    );
  }

  const rawKey = match[1];
  const keyHash = hashApiKey(rawKey);
  const admin = createAdminClient();

  const { data: apiKey } = await admin
    .from("api_keys")
    .select("id, user_id, revoked_at")
    .eq("key_hash", keyHash)
    .maybeSingle();

  if (!apiKey || apiKey.revoked_at) {
    return NextResponse.json(
      { error: "Invalid or revoked API key." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "Invalid JSON body. Expected { vault_id, message }." },
      { status: 400 }
    );
  }

  const vaultId = typeof body.vault_id === "string" ? body.vault_id.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!isValidUuid(vaultId)) {
    return NextResponse.json(
      { error: "A valid UUID vault_id is required." },
      { status: 400 }
    );
  }
  if (!message || message.length > 8000) {
    return NextResponse.json(
      { error: "message is required (1–8,000 characters)." },
      { status: 400 }
    );
  }

  // Strictly scope vault access to the API key's owner
  const { data: vault } = await admin
    .from("vaults")
    .select("id, user_id, widget_system_prompt")
    .eq("id", vaultId)
    .eq("user_id", apiKey.user_id)
    .maybeSingle();

  if (!vault) {
    return NextResponse.json(
      { error: "Vault not found or not owned by this API key." },
      { status: 404 }
    );
  }

  // Update last_used_at asynchronously (non-blocking)
  admin
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", apiKey.id)
    .then(() => {});

  // Resolve owner's BYOK settings — bypasses free quota limit when active
  const chatConfig = await resolveUserChatConfig(admin, apiKey.user_id);

  if (!chatConfig.isByok) {
    const { data: quotaRows, error: quotaError } = await admin.rpc(
      "consume_message_quota",
      { p_user_id: apiKey.user_id }
    );

    if (quotaError) {
      return NextResponse.json(
        { error: "Could not verify monthly message quota." },
        { status: 500 }
      );
    }

    const quota = Array.isArray(quotaRows) ? quotaRows[0] : quotaRows;
    if (!quota || !quota.allowed) {
      return NextResponse.json(
        {
          error:
            "Monthly message quota exceeded. Configure BYOK in Settings or upgrade to Pro.",
        },
        { status: 429 }
      );
    }
  }

  // Top-5 pgvector cosine similarity search scoped to owner + vault
  let matchedChunks: MatchedChunk[] = [];
  try {
    const queryEmbedding = await embedSearchQuery(message);
    const { data: matches } = await admin.rpc("match_context", {
      query_embedding: vectorToPgString(queryEmbedding),
      match_threshold: 0.25,
      match_count: 5,
      p_user_id: apiKey.user_id,
      p_vault_id: vaultId,
    });
    if (Array.isArray(matches)) {
      matchedChunks = matches as MatchedChunk[];
    }
  } catch (err) {
    console.error("[ContextVault] /api/v1/query embedding failed:", err);
  }

  const citations = buildCitations(matchedChunks);
  const topSimilarity =
    citations.length > 0
      ? Math.max(...citations.map((c) => c.similarity))
      : null;

  await admin.from("vault_query_logs").insert({
    vault_id: vaultId,
    user_id: apiKey.user_id,
    source: "api",
    query: message,
    top_similarity: topSimilarity,
  });

  const ragSystemPrompt = buildRagSystemPrompt(
    vault.widget_system_prompt,
    matchedChunks
  );

  try {
    const answer = await generateGroundedAnswer({
      systemPrompt: ragSystemPrompt,
      message,
      chatConfig,
    });

    return NextResponse.json({
      answer,
      citations: citations.map((c) => ({
        title: c.title,
        source_type: c.source_type,
        source_url: c.source_url ?? null,
        similarity: c.similarity,
        excerpt: c.excerpt,
      })),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to generate answer.",
      },
      { status: 500 }
    );
  }
}
