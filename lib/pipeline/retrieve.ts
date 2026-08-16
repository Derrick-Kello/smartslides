import { cosineSimilarity, embed } from "@/lib/ai/gemini";
import { listChunks } from "@/lib/repo/materials";

/**
 * Retrieval over the course's own material.
 *
 * Always scoped to one course. A student asking about normalisation in their
 * databases course must never be answered from their operating systems notes.
 */

export type RetrievedChunk = {
  text: string;
  page: number | null;
  section: string;
  score: number;
};

export async function retrieve(
  courseId: string,
  query: string,
  topK = 6
): Promise<RetrievedChunk[]> {
  const chunks = listChunks(courseId);
  if (chunks.length === 0) return [];

  const embedded = chunks.filter((c) => c.embedding.length > 0);
  if (embedded.length === 0) return keywordFallback(chunks, query, topK);

  const [queryVector] = await embed([query], "RETRIEVAL_QUERY");
  if (!queryVector) return keywordFallback(chunks, query, topK);

  return embedded
    .map((c) => ({
      text: c.text,
      page: c.page,
      section: c.section,
      score: cosineSimilarity(queryVector, c.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/** Used when embeddings are missing, so the tutor still cites real pages. */
function keywordFallback(
  chunks: { text: string; page: number | null; section: string }[],
  query: string,
  topK: number
): RetrievedChunk[] {
  const terms = query
    .toLowerCase()
    .split(/\W+/)
    .filter((t) => t.length > 3);
  if (terms.length === 0) {
    return chunks.slice(0, topK).map((c) => ({ ...c, score: 0 }));
  }

  return chunks
    .map((c) => {
      const haystack = c.text.toLowerCase();
      const score = terms.reduce(
        (sum, term) => sum + (haystack.includes(term) ? 1 : 0),
        0
      );
      return { text: c.text, page: c.page, section: c.section, score };
    })
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
