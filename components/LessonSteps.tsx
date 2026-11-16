"use client";
// Shows the lesson one chapter at a time. A bar at the bottom of the screen
// has Back and Next, and numbered buttons for the chapters reached so far;
// later chapters stay locked until you get to them.

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { copy, fill } from "@/lib/copy";
import { BUTTON, BUTTON_SOLID } from "./trade/TradeTicket";

export type LessonStep = { id: string; node: ReactNode };

type Progress = { at: string | null; reached: string | null };

// The place in the lesson lives in memory, mirrored to this browser's storage
// so coming back reopens the same chapter.
const STORAGE_KEY = "hedge-lab-lesson";
const START: Progress = { at: null, reached: null };
let current: Progress | undefined;
const listeners = new Set<() => void>();

function read(): Progress {
  if (!current) {
    current = START;
    try {
      const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved && typeof saved === "object") {
        const { at, reached } = saved as Record<string, unknown>;
        if (typeof at === "string" && typeof reached === "string") current = { at, reached };
      }
    } catch {
      // Storage can be blocked in private browsing, or hold something unreadable.
      // The lesson still works; it just starts from the top.
    }
  }
  return current;
}

function save(progress: Progress) {
  current = progress;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // See read().
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

type Props = {
  steps: LessonStep[];
  /** Shown under the last chapter. */
  end?: ReactNode;
};

export default function LessonSteps({ steps, end }: Props) {
  const progress = useSyncExternalStore(subscribe, read, () => START);
  // A saved chapter that no longer exists (say its data failed to load today) falls back to the start.
  const indexOf = (id: string | null) => Math.max(0, steps.findIndex((step) => step.id === id));
  const at = indexOf(progress.at);
  const reached = Math.max(at, indexOf(progress.reached));
  const last = steps.length - 1;

  // WHY: a new chapter should start at its top, with keyboard and screen-reader
  // focus on it, the way a new page would.
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    top.current?.focus({ preventScroll: true });
  }, [at]);

  function go(to: number) {
    moved.current = true;
    save({ at: steps[to].id, reached: steps[Math.max(reached, to)].id });
  }

  return (
    <>
      {/* The top padding keeps a chapter's first line clear of the top bar on phones. */}
      <div ref={top} tabIndex={-1} className="pt-6 outline-none lg:pt-0">
        {steps[at].node}
        {at === last && end}
      </div>

      {/* WHY sticky: the bar stays at the bottom of the screen, so Next is
          always in view however long the chapter is. */}
      <nav aria-label={copy.lesson.label} className="sticky bottom-0 z-40 border-t border-rule bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-x-3 px-4 sm:px-8">
          <button type="button" className={BUTTON} disabled={at === 0} onClick={() => go(at - 1)}>
            {copy.lesson.back}
          </button>

          {/* Phones show the position in words; wider screens get a button per chapter. */}
          <p className="mx-auto text-sm text-muted md:hidden">
            {at === 0 ? copy.lesson.start : fill(copy.lesson.position, { n: String(at), total: String(last) })}
          </p>
          <ol className="mx-auto hidden items-center gap-x-1 md:flex">
            {steps.map((step, i) => {
              const locked = i > reached;
              const name = i === 0 ? copy.lesson.start : fill(copy.lesson.chapter, { n: String(i) });
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    disabled={locked}
                    aria-current={i === at ? "step" : undefined}
                    aria-label={locked ? fill(copy.lesson.locked, { n: String(i) }) : name}
                    onClick={() => go(i)}
                    className={`num flex h-9 min-w-9 items-center justify-center rounded-full border px-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude ${
                      i === at
                        ? "border-ink bg-ink text-paper"
                        : locked
                          ? "border-transparent text-muted opacity-40"
                          : "border-rule text-ink hover:border-ink"
                    }`}
                  >
                    {i === 0 ? copy.lesson.start : i}
                  </button>
                </li>
              );
            })}
          </ol>

          {/* Hidden rather than removed on the last chapter, so the bar keeps its shape. */}
          <button
            type="button"
            className={`${BUTTON_SOLID} ${at === last ? "invisible" : ""}`}
            disabled={at === last}
            onClick={() => go(at + 1)}
          >
            {copy.lesson.next}
          </button>
        </div>
      </nav>
    </>
  );
}
