import { NextResponse } from "next/server";
import { getVerifiedUser } from "@/lib/supabase/server";
import { extractTextFromUrl } from "@/lib/scraper";
import { chunkText } from "@/lib/chunker";
import { embedDocumentChunks, vectorToPgString } from "@/lib/ai";
import { isValidUuid } from "@/lib/format";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid source ID" }, { status: 400 });
  }

  const { data: source, error: sourceErr } = await auth.supabase
    .from("knowledge_sources")
    .select("*")
    .eq("id", id)
    .eq("user_id", auth.id)
    .single();

  if (sourceErr || !source) {
    return NextResponse.json({ error: "Source not found." }, { status: 404 });
  }

  if (source.source_type !== "url" || !source.source_url) {
    return NextResponse.json(
      { error: "Only indexed URL sources can be re-synced." },
      { status: 400 }
    );
  }

  // 1. Re-scrape live page & generate fresh embeddings BEFORE deleting old chunks
  let scraped;
  try {
    scraped = await extractTextFromUrl(source.source_url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch live URL." },
      { status: 400 }
    );
  }

  if (scraped.text.length < 20) {
    return NextResponse.json(
      { error: "Re-scraped page did not contain enough readable text." },
      { status: 400 }
    );
  }

  const chunks = chunkText(scraped.text, 800, 150, 150);
  if (chunks.length === 0) {
    return NextResponse.json(
      { error: "No chunks could be generated from refreshed page." },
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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to embed refreshed chunks." },
      { status: 500 }
    );
  }

  // 2. Delete old chunks only after fresh embeddings succeed
  const { error: delErr } = await auth.supabase
    .from("context_chunks")
    .delete()
    .eq("source_id", source.id)
    .eq("user_id", auth.id);

  if (delErr) {
    return NextResponse.json(
      { error: `Failed to clear previous chunks: ${delErr.message}` },
      { status: 500 }
    );
  }

  // 3. Insert fresh chunks
  const chunkRows = chunks.map((chunk, idx) => ({
    source_id: source.id,
    vault_id: source.vault_id,
    user_id: auth.id,
    chunk_index: chunk.index,
    content: chunk.content,
    metadata: {
      title: source.title,
      source_type: "url",
      source_url: scraped.finalUrl,
      file_name: null,
      chunk_index: chunk.index,
    },
    embedding: vectorToPgString(embeddings[idx]),
  }));

  const insertBatchSize = 50;
  for (let i = 0; i < chunkRows.length; i += insertBatchSize) {
    const { error: insertErr } = await auth.supabase
      .from("context_chunks")
      .insert(chunkRows.slice(i, i + insertBatchSize));

    if (insertErr) {
      return NextResponse.json(
        { error: `Failed to save refreshed chunks: ${insertErr.message}` },
        { status: 500 }
      );
    }
  }

  // 4. Update source metadata & last_synced_at
  const { data: updated, error: updateErr } = await auth.supabase
    .from("knowledge_sources")
    .update({
      source_url: scraped.finalUrl,
      char_count: scraped.text.length,
      chunk_count: chunks.length,
      embedding_model: modelName,
      last_synced_at: new Date().toISOString(),
    })
    .eq("id", source.id)
    .eq("user_id", auth.id)
    .select("*")
    .single();

  if (updateErr || !updated) {
    return NextResponse.json(
      { error: updateErr?.message ?? "Failed to update source record." },
      { status: 500 }
    );
  }

  return NextResponse.json({ source: updated });
}
