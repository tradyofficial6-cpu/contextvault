import { NextResponse } from "next/server";
import { extractText } from "unpdf";
import { getVerifiedUser } from "@/lib/supabase/server";
import { chunkText } from "@/lib/chunker";
import { embedDocumentChunks, vectorToPgString } from "@/lib/ai";
import {
  FREE_SOURCE_LIMIT,
  MAX_UPLOAD_BYTES,
} from "@/lib/constants";
import {
  extractTextFromUrl,
  isLikelySitemapUrl,
  MAX_SITEMAP_URLS,
  parseSitemapUrls,
} from "@/lib/scraper";
import { isValidUuid } from "@/lib/format";
import type { KnowledgeSource, SourceType } from "@/types/database";
import type { SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const maxDuration = 60;

async function persistSourceAndChunks(args: {
  supabase: SupabaseClient;
  userId: string;
  vaultId: string;
  title: string;
  text: string;
  sourceType: SourceType;
  sourceUrl: string | null;
  fileName: string | null;
}): Promise<KnowledgeSource> {
  if (args.text.length < 20) {
    throw new Error(
      "Could not extract enough readable text (minimum 20 characters)."
    );
  }

  const chunks = chunkText(args.text, 800, 150, 150);
  if (chunks.length === 0) {
    throw new Error("No text chunks could be created from this source.");
  }

  const { embeddings, modelName } = await embedDocumentChunks(
    chunks.map((c) => c.content)
  );

  const { data: source, error: sourceError } = await args.supabase
    .from("knowledge_sources")
    .insert({
      user_id: args.userId,
      vault_id: args.vaultId,
      title: args.title.slice(0, 120),
      source_type: args.sourceType,
      source_url: args.sourceUrl,
      file_name: args.fileName,
      char_count: args.text.length,
      chunk_count: chunks.length,
      embedding_model: modelName,
      last_synced_at: args.sourceType === "url" ? new Date().toISOString() : null,
    })
    .select("*")
    .single();

  if (sourceError || !source) {
    throw new Error(sourceError?.message ?? "Failed to create knowledge source.");
  }

  const chunkRows = chunks.map((chunk, idx) => ({
    source_id: source.id,
    vault_id: args.vaultId,
    user_id: args.userId,
    chunk_index: chunk.index,
    content: chunk.content,
    metadata: {
      title: args.title.slice(0, 120),
      source_type: args.sourceType,
      source_url: args.sourceUrl,
      file_name: args.fileName,
      chunk_index: chunk.index,
    },
    embedding: vectorToPgString(embeddings[idx]),
  }));

  const insertBatchSize = 50;
  for (let i = 0; i < chunkRows.length; i += insertBatchSize) {
    const slice = chunkRows.slice(i, i + insertBatchSize);
    const { error: chunkError } = await args.supabase
      .from("context_chunks")
      .insert(slice);

    if (chunkError) {
      await args.supabase
        .from("knowledge_sources")
        .delete()
        .eq("id", source.id)
        .eq("user_id", args.userId);
      throw new Error(`Failed to store vector chunks: ${chunkError.message}`);
    }
  }

  return source as KnowledgeSource;
}

export async function POST(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [{ data: profile }, { count: sourceCount }, { data: byokRow }] =
    await Promise.all([
      auth.supabase.from("profiles").select("plan").eq("id", auth.id).single(),
      auth.supabase
        .from("knowledge_sources")
        .select("id", { count: "exact", head: true })
        .eq("user_id", auth.id),
      auth.supabase
        .from("user_ai_settings")
        .select("preferred_provider, openai_key_hint, google_key_hint, groq_key_hint")
        .eq("user_id", auth.id)
        .maybeSingle(),
    ]);

  const isPro = profile?.plan === "pro";
  const hasByok = Boolean(
    byokRow &&
      byokRow.preferred_provider !== "default" &&
      ((byokRow.preferred_provider === "openai" && byokRow.openai_key_hint) ||
        (byokRow.preferred_provider === "google" && byokRow.google_key_hint) ||
        (byokRow.preferred_provider === "groq" && byokRow.groq_key_hint))
  );
  const currentSources = sourceCount ?? 0;

  if (!isPro && !hasByok && currentSources >= FREE_SOURCE_LIMIT) {
    return NextResponse.json(
      {
        error: `Free plan supports up to ${FREE_SOURCE_LIMIT} knowledge sources. Delete a source, configure BYOK in Settings, or upgrade to Pro.`,
      },
      { status: 403 }
    );
  }

  const remainingQuota =
    isPro || hasByok ? MAX_SITEMAP_URLS : Math.max(0, FREE_SOURCE_LIMIT - currentSources);

  const resolveVaultId = async (supplied: unknown): Promise<string | null> => {
    if (typeof supplied === "string" && isValidUuid(supplied)) {
      const { data: v } = await auth.supabase
        .from("vaults")
        .select("id")
        .eq("id", supplied)
        .eq("user_id", auth.id)
        .maybeSingle();
      if (v?.id) return v.id;
    }
    const { data: fallback } = await auth.supabase
      .from("vaults")
      .select("id")
      .eq("user_id", auth.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    return fallback?.id ?? null;
  };

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();

    // 1. Multipart file upload (.txt, .md, .pdf)
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const uploaded = formData.get("file");
      const suppliedTitle = formData.get("title");
      const vaultId = await resolveVaultId(formData.get("vaultId"));

      if (!vaultId) {
        return NextResponse.json({ error: "Vault not found." }, { status: 400 });
      }
      if (!(uploaded instanceof File)) {
        return NextResponse.json(
          { error: "Please attach a .txt, .md, or .pdf file." },
          { status: 400 }
        );
      }
      if (uploaded.size === 0) {
        return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
      }
      if (uploaded.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Uploaded file exceeds the 8 MB limit." },
          { status: 400 }
        );
      }

      const fileName = uploaded.name.slice(0, 180);
      const lowerName = fileName.toLowerCase();
      const bytes = new Uint8Array(await uploaded.arrayBuffer());
      let text = "";

      if (lowerName.endsWith(".pdf")) {
        const result = await extractText(bytes, { mergePages: true });
        text = (Array.isArray(result.text) ? result.text.join("\n\n") : result.text).trim();
      } else if (lowerName.endsWith(".txt") || lowerName.endsWith(".md")) {
        text = new TextDecoder("utf-8").decode(bytes).trim();
      } else {
        return NextResponse.json(
          { error: "Only .txt, .md, and .pdf files are supported." },
          { status: 400 }
        );
      }

      const title =
        typeof suppliedTitle === "string" && suppliedTitle.trim()
          ? suppliedTitle.trim().slice(0, 120)
          : fileName.replace(/\.(txt|md|pdf)$/i, "").slice(0, 120) || fileName;

      const source = await persistSourceAndChunks({
        supabase: auth.supabase,
        userId: auth.id,
        vaultId,
        title,
        text,
        sourceType: "file",
        sourceUrl: null,
        fileName,
      });

      return NextResponse.json({ source, sources: [source] }, { status: 201 });
    }

    // 2. JSON body (single URL, sitemap.xml, or raw pasted text)
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const vaultId = await resolveVaultId(body.vaultId);
    if (!vaultId) {
      return NextResponse.json({ error: "Vault not found." }, { status: 400 });
    }

    if (body.type === "url" || typeof body.url === "string") {
      const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
      if (!rawUrl) {
        return NextResponse.json({ error: "URL is required." }, { status: 400 });
      }

      // Detect sitemap.xml crawling mode
      if (isLikelySitemapUrl(rawUrl)) {
        const crawlLimit = Math.min(MAX_SITEMAP_URLS, Math.max(1, remainingQuota));
        const pageUrls = await parseSitemapUrls(rawUrl, crawlLimit);

        const createdSources: KnowledgeSource[] = [];
        const failed: Array<{ url: string; reason: string }> = [];

        for (const pageUrl of pageUrls) {
          try {
            const scraped = await extractTextFromUrl(pageUrl);
            if (scraped.text.length < 20) {
              failed.push({ url: pageUrl, reason: "Insufficient readable text" });
              continue;
            }
            const source = await persistSourceAndChunks({
              supabase: auth.supabase,
              userId: auth.id,
              vaultId,
              title: scraped.pageTitle || new URL(pageUrl).pathname || pageUrl,
              text: scraped.text,
              sourceType: "url",
              sourceUrl: scraped.finalUrl,
              fileName: null,
            });
            createdSources.push(source);
          } catch (err) {
            failed.push({
              url: pageUrl,
              reason: err instanceof Error ? err.message : "Failed to index",
            });
          }
        }

        if (createdSources.length === 0) {
          return NextResponse.json(
            {
              error: `Sitemap found ${pageUrls.length} URL(s), but none could be indexed.`,
              failed,
            },
            { status: 400 }
          );
        }

        return NextResponse.json(
          {
            source: createdSources[0],
            sources: createdSources,
            sitemap: {
              discovered: pageUrls.length,
              indexed: createdSources.length,
              failed,
            },
          },
          { status: 201 }
        );
      }

      // Single webpage URL
      const scraped = await extractTextFromUrl(rawUrl);
      const title =
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim().slice(0, 120)
          : scraped.pageTitle.slice(0, 120);

      const source = await persistSourceAndChunks({
        supabase: auth.supabase,
        userId: auth.id,
        vaultId,
        title,
        text: scraped.text,
        sourceType: "url",
        sourceUrl: scraped.finalUrl,
        fileName: null,
      });

      return NextResponse.json({ source, sources: [source] }, { status: 201 });
    }

    // Raw text note
    const text = typeof body.text === "string" ? body.text.trim() : "";
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : "Untitled Note";

    const source = await persistSourceAndChunks({
      supabase: auth.supabase,
      userId: auth.id,
      vaultId,
      title,
      text,
      sourceType: "text",
      sourceUrl: null,
      fileName: null,
    });

    return NextResponse.json({ source, sources: [source] }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to index knowledge source.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
