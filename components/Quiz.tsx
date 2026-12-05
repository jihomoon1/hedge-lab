"use client";
// The check question at the end of a chapter. A wrong answer can be tried
// again; the right one shows the working and unlocks the next chapter.

import { useState } from "react";
import { copy } from "@/lib/copy";

type Props = {
  /** The chapter id, which is also the key of its question in copy.quiz.items. */
  id: string;
  /** True once this question has been answered correctly (now or on an earlier visit). */
  passed: boolean;
  /** True when the next chapter is still locked behind this question. */
  gates: boolean;
  onPass: () => void;
};

export default function Quiz({ id, passed, gates, onPass }: Props) {
  const text = copy.quiz;
  const item = text.items[id];
  const [picked, setPicked] = useState<number | null>(null);
  if (!item) return null;
  // Coming back to a chapter already passed shows the answer straight away.
  const chosen = picked ?? (passed ? item.answer : null);
  const right = chosen === item.answer;

  return (
    <section id={`quiz-${id}`} aria-labelledby={`quiz-${id}-title`} className="border-t border-rule">
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
        <p className="text-sm font-medium tracking-wide text-muted uppercase">{text.kicker}</p>
        <h3 id={`quiz-${id}-title`} className="mt-2 font-serif text-2xl leading-snug text-balance">
          {item.q}
        </h3>
        <ul className="mt-5 space-y-2">
          {item.options.map((option, i) => {
            const isChosen = chosen === i;
            const tone = !isChosen
              ? "border-rule hover:border-ink"
              : i === item.answer
                ? "border-gain bg-gain/10"
                : "border-loss bg-loss/10";
            return (
              <li key={option}>
                <button
                  type="button"
                  aria-pressed={isChosen}
                  disabled={right}
                  onClick={() => {
                    setPicked(i);
                    if (i === item.answer) onPass();
                  }}
                  className={`flex min-h-12 w-full items-center rounded-lg border px-4 py-2 text-left text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude ${tone}`}
                >
                  {option}
                </button>
              </li>
            );
          })}
        </ul>
        {/* role="status": screen readers read the result out as soon as it appears. */}
        <div role="status" className="mt-4 min-h-6 text-base leading-relaxed">
          {chosen === null ? (
            gates && <p className="text-sm text-muted">{text.unlocks}</p>
          ) : right ? (
            <p>
              <strong className="text-gain">{text.right}</strong> {item.why}
            </p>
          ) : (
            <p className="text-loss">{text.wrong}</p>
          )}
        </div>
      </div>
    </section>
  );
}
