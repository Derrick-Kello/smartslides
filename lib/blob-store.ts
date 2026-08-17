import fs from "fs";
import path from "path";
import { get, head, put } from "@vercel/blob";
import { DATA_ROOT } from "@/lib/db";

/**
 * Persists the SQLite database to Vercel Blob.
 *
 * Serverless instances only get writable storage in /tmp, which is per-instance
 * and recycled, so without this every cold start would present an empty app.
 * The strategy:
 *   - On server boot (instrumentation.ts), download the latest DB into /tmp.
 *   - After mutations, re-upload the DB file so the next instance can restore it.
 *
 * This is a single-user last-write-wins store — fine for a personal study app.
 * Everything degrades gracefully when the env var is missing (local dev).
 */

const DB_BLOB_PATH = "smartslides/db.sqlite";

/**
 * True on Vercel when Blob credentials are available: either the classic
 * long-lived read-write token or OIDC (BLOB_STORE_ID + VERCEL_OIDC_TOKEN,
 * which Vercel injects into functions automatically).
 */
export function blobEnabled(): boolean {
  if (process.env.VERCEL !== "1") return false;
  return (
    Boolean(process.env.BLOB_READ_WRITE_TOKEN) ||
    (Boolean(process.env.BLOB_STORE_ID) && Boolean(process.env.VERCEL_OIDC_TOKEN))
  );
}

/** Small clock-skew allowance when comparing remote upload time to local mtime. */
const SYNC_SKEW_MS = 2_000;

/**
 * How long a freshly-synced instance skips the Blob round-trip entirely.
 * Every request previously paid a head() network call even when the local DB
 * was already current; on a warm instance that is pure latency with no value.
 * The skew allowance above already tolerates ~2s of cross-instance staleness,
 * and callers re-sync with { force: true } whenever a looked-up record is
 * missing, so this cannot turn into a permanent stale view.
 */
const SYNC_THROTTLE_MS = 2_000;

async function downloadDb(buffer: Buffer): Promise<void> {
  const { closeDb } = await import("@/lib/db");
  closeDb();
  fs.mkdirSync(DATA_ROOT, { recursive: true });
  fs.writeFileSync(path.join(DATA_ROOT, "smartslides.db"), buffer);
}

/**
 * Fetch the current DB bytes through the SDK.
 *
 * Do not use a raw `fetch(existing.url)`: for private blobs the URL returned by
 * head() is unsigned, so an unauthenticated fetch gets a 403 and the sync
 * silently bails — every instance then serves an empty DB and created records
 * 404. get() signs the request with the same credentials put()/head() use.
 */
async function fetchDbBytes(): Promise<Buffer | null> {
  const result = await get(DB_BLOB_PATH, { access: "private" });
  if (!result || result.statusCode !== 200) return null;
  const chunks: Uint8Array[] = [];
  const reader = result.stream.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value as Uint8Array);
  }
  return Buffer.concat(chunks);
}

/**
 * Bring the local /tmp database up to date with Blob.
 *
 * Called at the top of every request (routes and data-loading pages). The local
 * file's mtime tracks the newest version this instance has seen, so a remote
 * uploadedAt newer than that mtime means another instance wrote meanwhile —
 * re-download. When the local copy is at least as new (this instance has
 * unsaved writes), leave it alone so local work is never clobbered.
 *
 * Pass `{ force: true }` to always download (used when a record a request is
 * looking for turns out to be missing, since the skew allowance can briefly
 * hide a write made on another instance).
 */
let syncLogCounter = 0;
let lastSyncAt = 0;

export async function syncDbFromBlob(options?: { force?: boolean }): Promise<void> {
  const now = Date.now();
  if (!options?.force && now - lastSyncAt < SYNC_THROTTLE_MS) return;
  lastSyncAt = now;

  const file = path.join(DATA_ROOT, "smartslides.db");
  const localMtime = fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0;

  if (!blobEnabled()) {
    if (syncLogCounter++ < 3) {
      console.log(
        `[blob] sync skipped (disabled, local ${new Date(localMtime).toISOString()})`
      );
    }
    return;
  }
  try {
    if (syncLogCounter++ < 3) {
      console.log(`[blob] sync start (local ${new Date(localMtime).toISOString()})`);
    }

    let existing: Awaited<ReturnType<typeof head>> | null = null;
    try {
      existing = await head(DB_BLOB_PATH);
    } catch {
      // Not found — nothing persisted yet.
    }
    if (!existing) {
      if (syncLogCounter++ < 3) console.log("[blob] sync: no remote blob yet");
      return;
    }

    const remoteTime = existing.uploadedAt.getTime();
    if (!options?.force && localMtime >= remoteTime - SYNC_SKEW_MS) {
      if (syncLogCounter++ < 3) {
        console.log(
          `[blob] sync: local current (local ${new Date(localMtime).toISOString()} >= remote ${new Date(remoteTime).toISOString()})`
        );
      }
      return;
    }

    const buffer = await fetchDbBytes();
    if (!buffer) return;
    await downloadDb(buffer);
    console.log(
      `[blob] synced db (${(buffer.length / 1024).toFixed(0)} KiB, remote ${new Date(remoteTime).toISOString()})`
    );
  } catch (error) {
    console.error("[blob] sync failed", error);
  }
}

/** Download the latest DB from Blob into /tmp if it is not already there. */
export async function restoreDb(): Promise<void> {
  if (!blobEnabled()) return;
  try {
    const file = path.join(DATA_ROOT, "smartslides.db");
    if (fs.existsSync(file)) return;

    let existing: Awaited<ReturnType<typeof head>> | null = null;
    try {
      existing = await head(DB_BLOB_PATH);
    } catch {
      // Not found — first run on this store.
    }
    if (!existing) return;

    const buffer = await fetchDbBytes();
    if (!buffer) return;

    await downloadDb(buffer);
    console.log(
      `[blob] restored db (${(buffer.length / 1024).toFixed(0)} KiB) from Blob`
    );
  } catch (error) {
    console.error("[blob] restore failed", error);
  }
}

/**
 * Upload the current DB file to Blob. Debounced so a rapid burst of mutations
 * (e.g. answering questions in a session) coalesces into one upload — the next
 * call after the window passes carries the latest state.
 */
let lastPersistAt = 0;
const DEBOUNCE_MS = 4_000;

export async function persistNow(): Promise<void> {
  if (!blobEnabled()) return;

  const now = Date.now();
  if (now - lastPersistAt < DEBOUNCE_MS) return;
  lastPersistAt = now;

  try {
    const { getDb } = await import("@/lib/db");
    getDb().pragma("wal_checkpoint(TRUNCATE)");

    const file = path.join(DATA_ROOT, "smartslides.db");
    if (!fs.existsSync(file)) return;

    await put(DB_BLOB_PATH, fs.readFileSync(file), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/octet-stream",
      cacheControlMaxAge: 0,
    });
    console.log(
      `[blob] persisted db (${(fs.statSync(file).size / 1024).toFixed(0)} KiB)`
    );
  } catch (error) {
    console.error("[blob] persist failed", error);
  }
}

/** Always persist, bypassing the debounce (used after major mutations). */
export async function persistNowForce(): Promise<void> {
  lastPersistAt = 0;
  await persistNow();
}
