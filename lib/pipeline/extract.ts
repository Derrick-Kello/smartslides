// MUST stay the first import: defines the browser globals pdfjs needs at
// module scope (see pdf-shim.ts) before pdf-parse is evaluated.
import "./pdf-shim";
import { PDFParse } from "pdf-parse";

/**
 * Extraction and semantic chunking.
 *
 * Chunks are built around meaning rather than a token count. Splitting
 * "binary search requires" from "a sorted array" because a limit was reached
 * produces retrieval hits that teach nothing, so paragraph and section
 * boundaries win over hitting an exact size.
 */

/**
 * pdfjs runs a "fake worker" on the main thread, loaded with a runtime
 * `import()` of pdf.worker.mjs relative to pdf.mjs. That computed path is
 * invisible to Vercel's file tracing, so the worker file is missing from the
 * deployed lambda and every upload failed with:
 *
 *   Setting up fake worker failed: Cannot find module
 *   '.../pdfjs-dist/legacy/build/pdf.worker.mjs'
 *
 * Importing the worker from our own code (a static specifier Turbopack
 * bundles into the server output) and registering it as
 * `globalThis.pdfjsWorker` makes pdfjs's fake-worker setup skip its own
 * dynamic import entirely.
 */
type PdfjsWorkerModule = { WorkerMessageHandler?: unknown };
let workerPromise: Promise<void> | null = null;

function ensureFakeWorker(): Promise<void> {
  const g = globalThis as unknown as { pdfjsWorker?: PdfjsWorkerModule };
  if (g.pdfjsWorker?.WorkerMessageHandler) return Promise.resolve();
  workerPromise ??= import("pdfjs-dist/legacy/build/pdf.worker.mjs").then(
    (module) => {
      (
        globalThis as unknown as { pdfjsWorker?: PdfjsWorkerModule }
      ).pdfjsWorker = module as PdfjsWorkerModule;
    }
  );
  return workerPromise;
}

export type PageText = { page: number; text: string };

export type ExtractedDocument = {
  pages: PageText[];
  fullText: string;
  pageCount: number;
};

export async function extractPdf(buffer: Buffer): Promise<ExtractedDocument> {
  await ensureFakeWorker();
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const pages = result.pages
      .map((p) => ({ page: p.num, text: normaliseWhitespace(p.text) }))
      .filter((p) => p.text.length > 0);

    return {
      pages,
      // Page markers survive into the prompt so the model can cite pages.
      fullText: pages.map((p) => `[page ${p.page}]\n${p.text}`).join("\n\n"),
      pageCount: result.total,
    };
  } finally {
    await parser.destroy().catch(() => {});
  }
}

function normaliseWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type SourceChunk = {
  ord: number;
  text: string;
  page: number | null;
  section: string;
};

const TARGET_CHARS = 1_400;
const MIN_CHARS = 300;

/**
 * A heading is a short line that is not a sentence. Slide decks and lecture
 * notes lean on these heavily, and they are the best section signal available
 * without a layout model.
 */
function looksLikeHeading(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length === 0 || trimmed.length > 80) return false;
  if (/[.!?;,]$/.test(trimmed)) return false;
  if (trimmed.split(/\s+/).length > 10) return false;
  const letters = trimmed.replace(/[^a-zA-Z]/g, "");
  if (letters.length < 3) return false;
  const upperRatio =
    letters.split("").filter((c) => c === c.toUpperCase()).length / letters.length;
  // All caps, or Title Case With Most Words Capitalised.
  return upperRatio > 0.7 || /^(\d+[.)]\s+)?[A-Z][^a-z]*$/.test(trimmed);
}

export function chunkDocument(pages: PageText[]): SourceChunk[] {
  const chunks: SourceChunk[] = [];
  let section = "";
  let buffer: string[] = [];
  let bufferPage: number | null = null;
  let bufferSection = "";
  let ord = 0;

  const flush = () => {
    const text = buffer.join("\n").trim();
    buffer = [];
    if (text.length < 40) return;
    chunks.push({ ord: ord++, text, page: bufferPage, section: bufferSection });
  };

  for (const { page, text } of pages) {
    for (const block of text.split(/\n\s*\n/)) {
      const trimmed = block.trim();
      if (!trimmed) continue;

      const firstLine = trimmed.split("\n")[0];
      if (looksLikeHeading(firstLine)) {
        // A new heading closes the current chunk unless it is still too small
        // to stand alone.
        if (buffer.join("\n").length >= MIN_CHARS) flush();
        section = firstLine.trim();
      }

      if (buffer.length === 0) {
        bufferPage = page;
        bufferSection = section;
      }
      buffer.push(trimmed);

      if (buffer.join("\n").length >= TARGET_CHARS) flush();
    }
  }
  flush();

  return chunks;
}
