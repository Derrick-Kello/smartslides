"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LayoutDashboard, Map, MessagesSquare } from "lucide-react";
import { cn } from "@/lib/utils";

export function CourseNav({ courseId }: { courseId: string }) {
  const pathname = usePathname();
  const base = `/course/${courseId}`;

  const items = [
    { href: base, label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: `${base}/map`, label: "Course map", icon: Map, exact: false },
    { href: `${base}/guide`, label: "Study guide", icon: BookOpen, exact: false },
    { href: `${base}/tutor`, label: "Tutor", icon: MessagesSquare, exact: false },
  ];

  return (
    <nav
      aria-label="Course sections"
      className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 sm:px-4"
    >
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition-colors",
              active
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
