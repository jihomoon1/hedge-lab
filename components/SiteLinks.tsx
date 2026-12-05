// The small row of links to the reference pages, shown at the bottom of
// every page (phones have no room for them in the top bar).

import Link from "next/link";
import { copy } from "@/lib/copy";

const LINK =
  "underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude";

export default function SiteLinks({ className }: { className?: string }) {
  return (
    <nav aria-label={copy.nav.more} className={`flex flex-wrap gap-x-5 gap-y-2 text-sm ${className ?? ""}`}>
      <Link href="/glossary" className={LINK}>
        {copy.nav.glossary}
      </Link>
      <Link href="/about" className={LINK}>
        {copy.about.title}
      </Link>
    </nav>
  );
}
