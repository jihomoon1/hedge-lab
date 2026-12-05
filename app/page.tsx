// The home page: says what Hedge Lab is and offers its two parts, the lesson
// and the trading simulator, instead of dropping visitors straight into one.

import Link from "next/link";
import { Corn, Pumpjack, Scene, SceneCompact } from "@/components/Scenery";
import SiteLinks from "@/components/SiteLinks";
import { copy } from "@/lib/copy";

const CTA =
  "mt-6 inline-flex min-h-11 items-center rounded-full border border-ink bg-ink px-5 text-sm font-medium text-paper group-hover:opacity-90";

export default function Home() {
  const text = copy.landing;
  const parts = [
    { href: "/lesson", Art: Pumpjack, ...text.learn, body: copy.meta.description, cta: text.learn.cta },
    { href: "/trade", Art: Corn, ...text.practice, body: copy.trade.meta.description, cta: copy.trade.lessonLink.cta },
  ];
  return (
    <main className="min-h-svh bg-paper text-ink">
      <div className="mx-auto max-w-5xl px-4 pt-28 pb-24 sm:px-8 sm:pt-36">
        <h1 className="font-serif text-5xl leading-tight sm:text-7xl">{copy.meta.name}</h1>
        <p className="mt-4 max-w-2xl text-xl leading-relaxed text-balance">{text.intro}</p>

        {/* Phones get a closer crop, so the drawing is not tiny. */}
        <SceneCompact className="mt-8 w-full sm:hidden" />
        <Scene className="mt-10 hidden w-full sm:block" />

        <ol className="mt-10 grid gap-6 md:grid-cols-2">
          {parts.map((part, i) => (
            <li key={part.href}>
              {/* WHY one big link: the whole card is clickable, so there is no
                  wrong place to click. */}
              <Link
                href={part.href}
                className="group flex h-full flex-col items-start rounded-lg border border-rule p-6 hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude sm:p-8"
              >
                <part.Art className="mb-5 h-20 text-ink" />
                <span className="text-sm font-medium tracking-wide text-muted uppercase">
                  {i + 1} · {part.kicker}
                </span>
                <span className="mt-2 font-serif text-2xl sm:text-3xl">{part.title}</span>
                <span className="mt-3 flex-1 leading-relaxed text-muted">{part.body}</span>
                <span className={CTA}>{part.cta}</span>
              </Link>
            </li>
          ))}
        </ol>

        <p className="mt-10 text-sm text-muted">{text.modeHint}</p>
        <SiteLinks className="mt-4" />
        <p className="mt-4 text-sm text-muted">
          {copy.footer.builtBy} · {copy.footer.disclaimer}
        </p>
      </div>
    </main>
  );
}
