import { Brand } from "@/app/components/app-shell";

/**
 * Shown instantly while any route segment streams its server component. The
 * pages sync the instance DB from Blob before rendering, so without this the
 * student stares at a blank screen for the duration of that round-trip.
 */
export default function Loading() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4 sm:px-6">
          <Brand className="shrink-0" />
        </div>
      </header>

      <main className="mx-auto max-w-6xl animate-pulse px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="h-8 w-48 rounded-md bg-muted" />
          <div className="mt-3 h-4 w-80 max-w-full rounded-md bg-muted" />

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="flex h-40 flex-col justify-between rounded-xl border bg-card p-5"
              >
                <div className="space-y-2.5">
                  <div className="h-4 w-3/4 rounded bg-muted" />
                  <div className="h-3 w-1/2 rounded bg-muted" />
                </div>
                <div className="space-y-2">
                  <div className="h-2 rounded-full bg-muted" />
                  <div className="h-3 w-2/5 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
