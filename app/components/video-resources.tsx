"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Clapperboard,
  ExternalLink,
  ListVideo,
  Loader2,
  MonitorPlay,
  Play,
  RefreshCw,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ConceptResource } from "@/lib/types";

const KIND_ICON = {
  channel: Clapperboard,
  video: Play,
  playlist: ListVideo,
} as const;

const KIND_LABEL = {
  channel: "Channel",
  video: "Video",
  playlist: "Playlist",
} as const;

type EmbedInfo = { kind: "video" | "playlist"; id: string };

/** Extract a YouTube video or playlist id from a URL, or null if not embeddable. */
function parseYoutubeEmbed(url: string): EmbedInfo | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m)\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id ? { kind: "video", id } : null;
    }
    if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
    if (u.pathname === "/watch") {
      const v = u.searchParams.get("v");
      if (v) return { kind: "video", id: v };
      const list = u.searchParams.get("list");
      return list ? { kind: "playlist", id: list } : null;
    }
    if (u.pathname.startsWith("/embed/")) {
      const id = u.pathname.split("/")[2];
      return id ? { kind: "video", id } : null;
    }
    if (u.pathname.startsWith("/shorts/")) {
      const id = u.pathname.split("/")[2];
      return id ? { kind: "video", id } : null;
    }
    if (u.pathname.startsWith("/playlist")) {
      const list = u.searchParams.get("list");
      return list ? { kind: "playlist", id: list } : null;
    }
    return null;
  } catch {
    return null;
  }
}

function embedSrc(embed: EmbedInfo): string {
  const base = "https://www.youtube-nocookie.com/embed";
  return embed.kind === "video"
    ? `${base}/${embed.id}`
    : `${base}/videoseries?list=${embed.id}`;
}

function thumbnailSrc(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function ResourcePlayer({
  resource,
  embed,
}: {
  resource: ConceptResource;
  embed: EmbedInfo;
}) {
  const [playing, setPlaying] = useState(false);

  return (
    <div className="overflow-hidden rounded-lg border bg-background">
      {playing ? (
        <div className="relative">
          <button
            type="button"
            onClick={() => setPlaying(false)}
            aria-label="Close embedded video"
            className="absolute top-2 right-2 z-10 flex size-7 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
          >
            <X className="size-3.5" aria-hidden />
          </button>
          <div className="aspect-video w-full">
            <iframe
              src={embedSrc(embed)}
              title={resource.title}
              className="size-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="group relative block w-full overflow-hidden bg-black text-left"
          aria-label={`Play ${resource.title}`}
        >
          {embed.kind === "video" ? (
            <img
              src={thumbnailSrc(embed.id)}
              alt=""
              loading="lazy"
              className="aspect-video w-full object-cover opacity-80 transition-all duration-300 group-hover:scale-[1.02] group-hover:opacity-100"
            />
          ) : (
            <div className="flex aspect-video w-full items-center justify-center gap-2 bg-gradient-to-br from-primary/20 via-muted to-background">
              <ListVideo className="size-8 text-primary" aria-hidden />
            </div>
          )}
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-black/60 ring-1 ring-white/30 backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 group-hover:bg-primary/90">
              <Play className="ml-0.5 size-5 fill-current text-white" aria-hidden />
            </span>
          </span>
          <span className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8">
            <span className="block text-xs font-medium text-white">
              {embed.kind === "video" ? "Watch here — no tab switch" : "Play playlist inline"}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}

export function VideoResources({ conceptId }: { conceptId: string }) {
  const [resources, setResources] = useState<ConceptResource[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (refresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/concepts/${conceptId}/resources${refresh ? "?refresh=1" : ""}`
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error ?? "Could not load video resources");
        }
        setResources(data.resources as ConceptResource[]);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not load");
      } finally {
        setLoading(false);
      }
    },
    [conceptId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-labelledby="watch-resources" className="rounded-xl border bg-card">
      <div className="flex items-center justify-between border-b px-5 py-3.5">
        <h2
          id="watch-resources"
          className="flex items-center gap-2 text-sm font-medium"
        >
          <MonitorPlay className="size-4 text-mastery-shaky" aria-hidden />
          Watch to understand
        </h2>
        {resources && resources.length > 0 && (
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={cn("size-3", loading && "animate-spin")} aria-hidden />
            Refresh
          </button>
        )}
      </div>

      <div className="p-5">
        {loading && resources === null ? (
          <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Searching for the best videos on this topic
          </div>
        ) : error && resources === null ? (
          <div className="py-4">
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-2 text-sm text-primary hover:underline"
            >
              Try again
            </button>
          </div>
        ) : resources && resources.length > 0 ? (
          <ul className="space-y-4">
            {resources.map((resource) => {
              const embed = parseYoutubeEmbed(resource.url);
              const Icon = KIND_ICON[resource.kind];
              if (embed) {
                return (
                  <li key={resource.id} className="grid gap-3 sm:grid-cols-[1fr_16rem]">
                    <div className="flex min-w-0 gap-3 p-1">
                      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-primary">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {resource.title}
                          </span>
                          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] tracking-wide text-muted-foreground uppercase">
                            {KIND_LABEL[resource.kind]}
                          </span>
                        </span>
                        {resource.creator && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {resource.creator}
                          </span>
                        )}
                        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                          {resource.reason}
                        </span>
                        <a
                          href={resource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          Open on YouTube
                          <ExternalLink className="size-3" aria-hidden />
                        </a>
                      </span>
                    </div>
                    <ResourcePlayer resource={resource} embed={embed} />
                  </li>
                );
              }
              return (
                <li key={resource.id}>
                  <a
                    href={resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex gap-3 rounded-lg p-2 transition-colors hover:bg-muted/60"
                  >
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-primary">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium group-hover:text-primary">
                          {resource.title}
                        </span>
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] tracking-wide text-muted-foreground uppercase">
                          {KIND_LABEL[resource.kind]}
                        </span>
                      </span>
                      {resource.creator && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {resource.creator}
                        </span>
                      )}
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                        {resource.reason}
                      </span>
                    </span>
                    <ExternalLink
                      className="mt-1 size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden
                    />
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-4 text-sm text-muted-foreground">
            No reliable videos found for this one yet.
          </p>
        )}

        {resources && resources.length > 0 && (
          <p className="mt-3 border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
            {resources.some((r) => r.source === "knowledge")
              ? "Chosen from well-known educational channels. Search was unavailable, so verify links before relying on them."
              : "Found with a live web search, so the links are current."}
          </p>
        )}
      </div>
    </section>
  );
}
