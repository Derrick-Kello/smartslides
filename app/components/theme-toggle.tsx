"use client";

import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "smartslides-theme";

/**
 * Theme toggle with no React state.
 *
 * The current theme already lives on the root element, put there before first
 * paint by ThemeScript. Mirroring it into state would only reintroduce the
 * hydration mismatch that script exists to prevent, so the icon and its label
 * are switched with the dark variant instead.
 */
export function ThemeToggle() {
  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.style.colorScheme = next ? "dark" : "light";
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Private browsing. The toggle still works, it just will not persist.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      <Moon className="size-4 dark:hidden" aria-hidden />
      <Sun className="hidden size-4 dark:block" aria-hidden />
      <span className="sr-only dark:hidden">Switch to dark theme</span>
      <span className="sr-only hidden dark:inline">Switch to light theme</span>
    </button>
  );
}
