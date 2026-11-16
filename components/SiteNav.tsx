"use client";
// The bar across the top of every page: the site name, links to the lesson
// and the trading simulator, and the Plain English / Desk Speak switch.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { copy } from "@/lib/copy";
import ModeToggle from "./ModeToggle";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude";

const PAGES = [
  { href: "/", label: copy.nav.lesson },
  { href: "/trade", label: copy.nav.simulator },
] as const;

export default function SiteNav() {
  const pathname = usePathname();
  return (
    // WHY fixed: the bar stays on screen while you scroll the long lesson, so
    // the simulator is always one click away.
    <header className="fixed inset-x-0 top-0 z-50 border-b border-rule bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-x-1 px-4 sm:gap-x-2 sm:px-8">
        {/* Phones drop the site name so the links and the switch fit on one line. */}
        <Link href="/" className={`mr-4 hidden font-serif text-lg sm:block ${FOCUS}`}>
          {copy.meta.name}
        </Link>
        <nav aria-label={copy.nav.label} className="flex items-center gap-x-1">
          {PAGES.map((page) => {
            const current = pathname === page.href;
            return (
              <Link
                key={page.href}
                href={page.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-9 items-center rounded-full px-3 text-sm font-medium ${FOCUS} ${
                  current ? "text-ink underline decoration-crude decoration-2 underline-offset-8" : "text-muted hover:text-ink"
                }`}
              >
                {page.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto">
          <ModeToggle />
        </div>
      </div>
    </header>
  );
}
