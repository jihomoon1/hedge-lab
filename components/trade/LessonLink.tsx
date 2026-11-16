"use client";
// The invitation at the end of the lesson to try the trading simulator.

import Link from "next/link";
import { copy } from "@/lib/copy";
import { useMode } from "../ModeToggle";

export default function LessonLink() {
  const mode = useMode();
  const text = copy.trade.lessonLink;
  return (
    <section aria-labelledby="trade-link-title" className="border-t border-rule">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-12 sm:px-8">
        <h2 id="trade-link-title" className="font-serif text-2xl leading-snug text-balance sm:text-3xl">
          {text[mode]}
        </h2>
        <Link
          href="/trade"
          className="flex min-h-11 items-center rounded-full border border-ink bg-ink px-5 text-sm font-medium text-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude"
        >
          {text.cta}
        </Link>
      </div>
    </section>
  );
}
