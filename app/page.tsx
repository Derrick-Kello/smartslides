import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { HomeClient } from "./home-client";

function HomeFallback() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">Starting…</p>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <HomeClient />
    </Suspense>
  );
}
