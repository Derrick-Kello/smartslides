import Anthropic from "@anthropic-ai/sdk";

export const client = new Anthropic();

// Use Haiku for lighter tasks, Sonnet for deep analysis
export const MODELS = {
  light: "claude-haiku-4-5-20251001",
  heavy: "claude-sonnet-4-6",
} as const;

interface CallOptions {
  model?: keyof typeof MODELS;
  maxTokens?: number;
  system?: string;
  messages: { role: "user" | "assistant"; content: string }[];
}

export async function callClaude({
  model = "light",
  maxTokens = 4096,
  system,
  messages,
}: CallOptions): Promise<string> {
  const maxRetries = 3;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await client.messages.create({
        model: MODELS[model],
        max_tokens: maxTokens,
        ...(system ? { system } : {}),
        messages,
      });

      const content = response.content[0];
      return content.type === "text" ? content.text : "";
    } catch (error: unknown) {
      const isRateLimit =
        error instanceof Error &&
        "status" in error &&
        (error as { status: number }).status === 429;

      if (isRateLimit && attempt < maxRetries - 1) {
        // Parse retry-after header or use exponential backoff
        let waitMs = (attempt + 1) * 15_000; // 15s, 30s, 45s

        const headers = (error as { headers?: Headers }).headers;
        if (headers) {
          const retryAfter = headers.get?.("retry-after");
          if (retryAfter) {
            waitMs = Math.min(parseInt(retryAfter, 10) * 1000, 60_000);
          }
        }

        console.log(
          `Rate limited. Waiting ${Math.round(waitMs / 1000)}s before retry ${attempt + 2}/${maxRetries}...`
        );
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }

      if (isRateLimit) {
        throw new Error(
          "RATE_LIMITED: API rate limit exceeded. Please wait a minute and try again."
        );
      }

      throw error;
    }
  }

  throw new Error("Max retries exceeded");
}

/**
 * Truncate slide text to fit within token limits.
 * Rough estimate: 1 token ≈ 4 chars. Keep under ~7k tokens for input
 * to leave room for system prompt + response.
 */
export function truncateForContext(text: string, maxChars = 24_000): string {
  if (text.length <= maxChars) return text;
  const half = Math.floor(maxChars / 2);
  return (
    text.slice(0, half) +
    "\n\n[... middle content truncated to fit token limits ...]\n\n" +
    text.slice(-half)
  );
}
