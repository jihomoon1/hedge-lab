// The glossary page: every term the lesson uses, in both vocabularies.

import type { Metadata } from "next";
import GlossaryList from "@/components/GlossaryList";
import SiteLinks from "@/components/SiteLinks";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.glossaryPage.metaTitle,
  description: copy.glossaryPage.intro,
  openGraph: { title: copy.glossaryPage.metaTitle, description: copy.glossaryPage.intro, url: "/glossary" },
};

export default function GlossaryPage() {
  const text = copy.glossaryPage;
  return (
    <main className="min-h-svh bg-paper text-ink">
      <div className="mx-auto max-w-7xl px-4 pt-28 pb-24 sm:px-8">
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">{text.title}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed">{text.intro}</p>
        <div className="mt-10">
          <GlossaryList />
        </div>
        <SiteLinks className="mt-16 border-t border-rule pt-6" />
      </div>
    </main>
  );
}
