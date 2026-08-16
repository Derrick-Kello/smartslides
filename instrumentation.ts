/**
 * Runs once when a server instance boots (including each serverless cold
 * start). Pulls the latest database from Blob into /tmp so the instance starts
 * with the user's data instead of an empty database.
 *
 * The restore path needs Node built-ins (fs, better-sqlite3), so it is hidden
 * behind a NEXT_RUNTIME guard: Next evaluates this constant at build time and
 * drops the import from the Edge bundle entirely.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { restoreDb } = await import("./lib/blob-store");
    await restoreDb();
  }
}
