export interface TextChunk {
  index: number;
  content: string;
}

export const DEFAULT_CHUNK_SIZE = 800;
export const DEFAULT_CHUNK_OVERLAP = 150;
export const MAX_CHUNKS_PER_SOURCE = 150;

/**
 * Normalizes extracted document/web text and splits it into ~800-character
 * overlapping chunks, preferring paragraph, sentence, or whitespace boundaries.
 */
export function chunkText(
  rawText: string,
  chunkSize: number = DEFAULT_CHUNK_SIZE,
  overlap: number = DEFAULT_CHUNK_OVERLAP,
  maxChunks: number = MAX_CHUNKS_PER_SOURCE
): TextChunk[] {
  const cleaned = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleaned) return [];

  const safeOverlap = Math.min(Math.max(overlap, 0), Math.floor(chunkSize / 2));
  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < cleaned.length && chunks.length < maxChunks) {
    let end = Math.min(start + chunkSize, cleaned.length);

    if (end < cleaned.length) {
      const windowSlice = cleaned.slice(start, end);
      const minBreak = Math.floor(chunkSize * 0.55);

      const paragraphBreak = windowSlice.lastIndexOf("\n\n");
      const sentenceBreak = Math.max(
        windowSlice.lastIndexOf(". "),
        windowSlice.lastIndexOf(".\n"),
        windowSlice.lastIndexOf("? "),
        windowSlice.lastIndexOf("! ")
      );
      const lineBreak = windowSlice.lastIndexOf("\n");
      const wordBreak = windowSlice.lastIndexOf(" ");

      if (paragraphBreak >= minBreak) {
        end = start + paragraphBreak + 2;
      } else if (sentenceBreak >= minBreak) {
        end = start + sentenceBreak + 2;
      } else if (lineBreak >= minBreak) {
        end = start + lineBreak + 1;
      } else if (wordBreak >= minBreak) {
        end = start + wordBreak + 1;
      }
    }

    const piece = cleaned.slice(start, end).trim();
    if (piece.length > 0) {
      chunks.push({ index: chunks.length, content: piece });
    }

    if (end >= cleaned.length) break;

    const nextStart = Math.max(end - safeOverlap, start + 1);
    start = nextStart;
  }

  return chunks;
}

export function cleanExcerpt(content: string, maxLength = 220): string {
  const flat = content.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLength) return flat;
  return `${flat.slice(0, maxLength).trimEnd()}…`;
}
