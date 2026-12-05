"use client";
// The bar across the top of every page: the site name, links to the lesson
// and the trading simulator, and the Plain English / Desk Speak switch.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { copy } from "@/lib/copy";
import ModeToggle from "./ModeToggle";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude";

// The last two are reference pages: phones have no room for them here, so
// there they are reached from the links at the bottom of each page.
const PAGES = [
  { href: "/lesson", label: copy.nav.lesson, wideOnly: false },
  { href: "/trade", label: copy.nav.simulator, wideOnly: false },
  { href: "/glossary", label: copy.nav.glossary, wideOnly: true },
  { href: "/about", label: copy.nav.about, wideOnly: true },
] as const;

export default function SiteNav() {
  const pathname = usePathname();
  return (
    // WHY fixed: the bar stays on screen while you scroll the long lesson, so
    // the simulator is always one click away.
    <header className="fixed inset-x-0 top-0 z-50 border-b border-rule bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-x-1 px-4 sm:gap-x-2 sm:px-8">
        {/* The way back to the home page. Phones show a small house instead
            of the name, so the links and the switch still fit on one line. */}
        <Link href="/" aria-label={copy.nav.home} className={`flex min-h-9 items-center sm:mr-4 ${FOCUS}`}>
          <svg aria-hidden viewBox="0 0 20 20" className="size-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <path d="M3 9.5 10 3l7 6.5V17h-4.5v-4.5h-5V17H3z" />
          </svg>
          <span className="hidden font-serif text-lg sm:block">{copy.meta.name}</span>
        </Link>
        <nav aria-label={copy.nav.label} className="flex items-center gap-x-1">
          {PAGES.map((page) => {
            const current = pathname === page.href;
            return (
              <Link
                key={page.href}
                href={page.href}
                aria-current={current ? "page" : undefined}
                className={`min-h-9 items-center rounded-full px-2 text-sm font-medium sm:px-3 ${page.wideOnly ? "hidden md:flex" : "flex"} ${FOCUS} ${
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
