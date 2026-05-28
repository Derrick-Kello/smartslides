import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

// If a parent folder has its own lockfile, Turbopack can pick the wrong root and
// resolve stale paths (e.g. an old lib/prisma.ts). Anchor the app to this directory.
const appDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  turbopack: {
    root: appDir,
  },
  serverExternalPackages: ["pdf-parse", "better-sqlite3"],
};

export default nextConfig;
