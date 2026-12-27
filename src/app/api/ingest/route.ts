import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { extractText } from "unpdf";
import { getVerifiedUser } from "@/lib/supabase/server";
import { chunkText } from "@/lib/chunker";
import { embedDocumentChunks, vectorToPgString } from "@/lib/ai";
import {
  FREE_SOURCE_LIMIT,
  MAX_UPLOAD_BYTES,
  MAX_URL_BYTES,
} from "@/lib/constants";
import { validateSafePublicUrl } from "@/lib/url-safety";
import type { SourceType } from "@/types/database";

export const runtime = "nodejs";
export const maxDuration = 60;

async function extractTextFromUrl(rawUrl: string): Promise<{
  text: string;
  pageTitle: string;
  finalUrl: string;
}> {
  const safeUrl = await validateSafePublicUrl(rawUrl);

  const response = await fetch(safeUrl.toString(), {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(12000),
    headers: {
      "User-Agent": "ContextVaultBot/1.0 (+https://contextvault.app)",
      Accept: "text/html,text/plain,text/markdown;q=0.9,*/*;q=0.5",
    },
  });

  // Handle up to 1 safe redirect explicitly after re-validating SSRF rules
  let targetRes = response;
  let finalUrl = safeUrl.toString();

  if (
    response.status >= 300 &&
    response.status < 400 &&
    response.headers.get("location")
  ) {
    const redirected = new URL(response.headers.get("location")!, safeUrl);
    const validatedRedirect = await validateSafePublicUrl(redirected.toString());
    finalUrl = validatedRedirect.toString();
    targetRes = await fetch(finalUrl, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        "User-Agent": "ContextVaultBot/1.0 (+https://contextvault.app)",
        Accept: "text/html,text/plain,text/markdown;q=0.9,*/*;q=0.5",
      },
    });
  }

  if (!targetRes.ok) {
    throw new Error(`URL returned HTTP ${targetRes.status}.`);
  }

  const contentType = (targetRes.headers.get("content-type") || "").toLowerCase();
  if (
    !contentType.includes("text/") &&
    !contentType.includes("application/xhtml") &&
    !contentType.includes("application/json")
  ) {
    throw new Error(`Unsupported content type: ${contentType || "unknown"}.`);
  }

  const arrayBuffer = await targetRes.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_URL_BYTES) {
    throw new Error("The fetched page exceeds the 2 MB size limit.");
  }

  const rawBody = new TextDecoder("utf-8").decode(arrayBuffer);

  if (contentType.includes("text/plain") || contentType.includes("text/markdown")) {
    return {
      text: rawBody.trim(),
      pageTitle: new URL(finalUrl).hostname,
      finalUrl,
    };
  }

  const $ = cheerio.load(rawBody);
  const pageTitle =
    $("title").first().text().replace(/\s+/g, " ").trim() ||
    $("h1").first().text().replace(/\s+/g, " ").trim() ||
    new URL(finalUrl).hostname;

  // Strip non-content boilerplate before extracting readable text
  $(
    "script, style, noscript, iframe, svg, canvas, nav, footer, header, aside, form, button"
  ).remove();

  const mainContent = $("main, article, [role='main']").first();
  const root = mainContent.length > 0 ? mainContent : $("body");

  const blocks: string[] = [];
  root.find("h1, h2, h3, h4, p, li, pre, td, th, blockquote").each((_, el) => {
    const line = $(el).text().replace(/\s+/g, " ").trim();
    if (line.length >= 2) blocks.push(line);
  });

  const extracted =
    blocks.length > 0
      ? blocks.join("\n\n")
      : root.text().replace(/\s+/g, " ").trim();

  return { text: extracted, pageTitle, finalUrl };
}

export async function POST(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Enforce Free-tier source limit (Pro has unlimited)
  const [{ data: profile }, { count: sourceCount }] = await Promise.all([
    auth.supabase
      .from("profiles")
      .select("plan")
      .eq("id", auth.id)
      .single(),
    auth.supabase
      .from("knowledge_sources")
      .select("id", { count: "exact", head: true })
      .eq("user_id", auth.id),
  ]);

  if (profile?.plan !== "pro" && (sourceCount ?? 0) >= FREE_SOURCE_LIMIT) {
    return NextResponse.json(
      {
        error: `Free plan supports up to ${FREE_SOURCE_LIMIT} knowledge sources. Delete a source or upgrade to Pro for unlimited documents and URLs.`,
      },
      { status: 403 }
    );
  }

  let title = "";
  let text = "";
  let sourceType: SourceType = "text";
  let sourceUrl: string | null = null;
  let fileName: string | null = null;

  try {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const uploaded = formData.get("file");
      const suppliedTitle = formData.get("title");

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

      fileName = uploaded.name.slice(0, 180);
      sourceType = "file";
      const lowerName = fileName.toLowerCase();
      const bytes = new Uint8Array(await uploaded.arrayBuffer());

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

      title =
        typeof suppliedTitle === "string" && suppliedTitle.trim()
          ? suppliedTitle.trim().slice(0, 120)
          : fileName.replace(/\.(txt|md|pdf)$/i, "").slice(0, 120) || fileName;
    } else {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
      }

      if (body.type === "url" || typeof body.url === "string") {
        const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
        if (!rawUrl) {
          return NextResponse.json({ error: "URL is required." }, { status: 400 });
        }

        const scraped = await extractTextFromUrl(rawUrl);
        text = scraped.text;
        sourceType = "url";
        sourceUrl = scraped.finalUrl;
        title =
          typeof body.title === "string" && body.title.trim()
            ? body.title.trim().slice(0, 120)
            : scraped.pageTitle.slice(0, 120);
      } else {
        text = typeof body.text === "string" ? body.text.trim() : "";
        sourceType = "text";
        title =
          typeof body.title === "string" && body.title.trim()
            ? body.title.trim().slice(0, 120)
            : "Untitled Note";
      }
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to extract text from input.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (text.length < 20) {
    return NextResponse.json(
      {
        error:
          "Could not extract enough readable text (minimum 20 characters). Scanned image-only PDFs are not supported without OCR.",
      },
      { status: 400 }
    );
  }

  const chunks = chunkText(text, 800, 150, 150);
  if (chunks.length === 0) {
    return NextResponse.json(
      { error: "No text chunks could be created from this source." },
      { status: 400 }
    );
  }

  let embeddings: number[][];
  let modelName: string;
  try {
    const result = await embedDocumentChunks(chunks.map((c) => c.content));
    embeddings = result.embeddings;
    modelName = result.modelName;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate vector embeddings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  // Create source record
  const { data: source, error: sourceError } = await auth.supabase
    .from("knowledge_sources")
    .insert({
      user_id: auth.id,
      title,
      source_type: sourceType,
      source_url: sourceUrl,
      file_name: fileName,
      char_count: text.length,
      chunk_count: chunks.length,
      embedding_model: modelName,
    })
    .select("*")
    .single();

  if (sourceError || !source) {
    return NextResponse.json(
      { error: sourceError?.message ?? "Failed to create knowledge source." },
      { status: 500 }
    );
  }

  // Insert chunks in batches so PostgREST payloads stay crisp
  const chunkRows = chunks.map((chunk, idx) => ({
    source_id: source.id,
    user_id: auth.id,
    chunk_index: chunk.index,
    content: chunk.content,
    metadata: {
      title,
      source_type: sourceType,
      source_url: sourceUrl,
      file_name: fileName,
      chunk_index: chunk.index,
    },
    embedding: vectorToPgString(embeddings[idx]),
  }));

  const insertBatchSize = 50;
  for (let i = 0; i < chunkRows.length; i += insertBatchSize) {
    const slice = chunkRows.slice(i, i + insertBatchSize);
    const { error: chunkError } = await auth.supabase
      .from("context_chunks")
      .insert(slice);

    if (chunkError) {
      // Roll back the source row so we don't leave partial/empty indexed sources
      await auth.supabase
        .from("knowledge_sources")
        .delete()
        .eq("id", source.id)
        .eq("user_id", auth.id);
      return NextResponse.json(
        { error: `Failed to store vector chunks: ${chunkError.message}` },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ source }, { status: 201 });
}
