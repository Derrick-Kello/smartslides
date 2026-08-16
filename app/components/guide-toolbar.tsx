"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function GuideToolbar() {
  return (
    <Button
      variant="outline"
      onClick={() => window.print()}
      aria-label="Print the study guide"
      className="print:hidden"
    >
      <Printer className="size-4" aria-hidden />
      Print
    </Button>
  );
}
