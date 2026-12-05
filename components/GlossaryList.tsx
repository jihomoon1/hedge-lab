// The glossary: every underlined term, in both vocabularies, with its
// definition. Used in the lesson's footer and on the glossary page.

import { copy, terms } from "@/lib/copy";

export default function GlossaryList() {
  // In the order the story introduces them.
  return (
    <dl className="grid gap-x-12 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
      {Object.entries(terms).map(([key, term]) => (
        <div key={key} id={key} className="scroll-mt-20">
          <dt className="font-medium">
            <span className="block first-letter:uppercase">{term.plain}</span>
            <span className="num mt-0.5 block text-sm font-normal text-muted">
              {copy.footer.deskHeading}: {term.desk}
            </span>
          </dt>
          <dd className="mt-1 text-sm leading-relaxed text-ink">{term.def}</dd>
        </div>
      ))}
    </dl>
  );
}
