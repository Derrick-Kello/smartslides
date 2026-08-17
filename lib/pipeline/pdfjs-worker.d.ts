/**
 * pdfjs-dist ships no types for the worker entry. Only WorkerMessageHandler
 * is needed here — it is what pdfjs's fake-worker setup checks on
 * `globalThis.pdfjsWorker` (see extract.ts).
 */
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: unknown;
}
