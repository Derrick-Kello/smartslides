/** Shared quizzes in `.data/` — use external storage if the host has no writable disk. */
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

export type SharedQuizRow = {
  id: string;
  createdAt: string;
  title: string | null;
  questions: string;
};

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_FILE = path.join(DATA_DIR, "shared-quizzes.json");

let writeChain = Promise.resolve();

async function readStore(): Promise<Record<string, SharedQuizRow>> {
  try {
    const raw = await readFile(STORE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, SharedQuizRow>;
  } catch {
    return {};
  }
}

function enqueueWrite(fn: () => Promise<void>): Promise<void> {
  const next = writeChain.then(fn, fn);
  writeChain = next.then(
    () => {},
    () => {},
  );
  return next;
}

export async function createSharedQuiz(
  title: string | null,
  questionsJson: string,
): Promise<string> {
  const id = randomUUID();
  const row: SharedQuizRow = {
    id,
    createdAt: new Date().toISOString(),
    title,
    questions: questionsJson,
  };

  await enqueueWrite(async () => {
    await mkdir(DATA_DIR, { recursive: true });
    const all = await readStore();
    all[id] = row;
    await writeFile(STORE_FILE, JSON.stringify(all, null, 0), "utf-8");
  });

  return id;
}

export async function getSharedQuiz(
  id: string,
): Promise<SharedQuizRow | null> {
  const all = await readStore();
  return all[id] ?? null;
}
