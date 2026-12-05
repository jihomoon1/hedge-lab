"use client";
// Shows the lesson one chapter at a time. Each chapter opens with what it
// teaches and ends with a check question; answering it unlocks the next
// chapter. A bar at the bottom of the screen has Back, Next and the list of
// chapters.

import { Activity, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { copy, fill } from "@/lib/copy";
import { useMode } from "./ModeToggle";
import Quiz from "./Quiz";
import { BUTTON, BUTTON_SOLID } from "./trade/TradeTicket";

export type LessonStep = {
  id: string;
  /** The chapter's short name in each vocabulary, e.g. "The futures curve". */
  name: { plain: string; desk: string };
  node: ReactNode;
};

type Progress = {
  at: string | null;
  reached: string | null;
  /** Ids of the chapters whose check question has been answered correctly. */
  passed: string[];
};

// The place in the lesson lives in memory, mirrored to this browser's storage
// so coming back reopens the same chapter.
const STORAGE_KEY = "hedge-lab-lesson";
const START: Progress = { at: null, reached: null, passed: [] };
let current: Progress | undefined;
const listeners = new Set<() => void>();

function read(): Progress {
  if (!current) {
    current = START;
    try {
      const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved && typeof saved === "object") {
        const { at, reached, passed } = saved as Record<string, unknown>;
        if (typeof at === "string" && typeof reached === "string") {
          current = {
            at,
            reached,
            passed: Array.isArray(passed) ? passed.filter((id): id is string => typeof id === "string") : [],
          };
        }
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
  const mode = useMode();
  const progress = useSyncExternalStore(subscribe, read, () => START);
  // A saved chapter that no longer exists (say its data failed to load today) falls back to the start.
  const indexOf = (id: string | null) => Math.max(0, steps.findIndex((step) => step.id === id));
  const at = indexOf(progress.at);
  const reached = Math.max(at, indexOf(progress.reached));
  const last = steps.length - 1;
  const step = steps[at];

  const hasQuiz = (id: string) => id in copy.quiz.items;
  const passed = (id: string) => progress.passed.includes(id);
  // The next chapter opens once this one's question is answered. Chapters
  // already reached stay open.
  const gated = at === reached && at < last && hasQuiz(step.id) && !passed(step.id);

  // WHY: chapters you have opened stay alive in the background (hidden), so
  // going back to one finds its sliders where you left them.
  const [opened, setOpened] = useState<string[]>([]);
  const alive = opened.includes(step.id) ? opened : [...opened, step.id];
  if (alive !== opened) setOpened(alive);

  // WHY: a new chapter should start at its top, with keyboard and screen-reader
  // focus on it, the way a new page would.
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    top.current?.focus({ preventScroll: true });
  }, [at]);

  const [listOpen, setListOpen] = useState(false);
  // Pressing Next before answering points at the question instead of doing nothing.
  const [nudged, setNudged] = useState(false);

  function go(to: number) {
    moved.current = true;
    setListOpen(false);
    setNudged(false);
    save({ ...progress, at: steps[to].id, reached: steps[Math.max(reached, to)].id });
  }

  function next() {
    if (!gated) return go(at + 1);
    setNudged(true);
    const quiz = document.getElementById(`quiz-${step.id}`);
    quiz?.scrollIntoView({ behavior: "smooth", block: "center" });
    quiz?.querySelector("button")?.focus({ preventScroll: true });
  }

  const nameOf = (i: number) =>
    i === 0 ? copy.lesson.start : fill(copy.lesson.chapter, { n: String(i), name: steps[i].name[mode] });
  const learn = copy.learn[step.id];

  return (
    <>
      <div ref={top} tabIndex={-1} className="outline-none">
        {/* Where you are in the lesson: "Chapter 3 of 9", a bar that fills
            up, and what this chapter teaches. The top padding keeps it clear
            of the fixed top bar. */}
        {at > 0 && (
          <div className="mx-auto max-w-7xl px-4 pt-[4.5rem] pb-3 sm:px-8">
            <div className="flex items-center gap-x-4">
              <p className="shrink-0 text-sm font-medium text-muted">
                {fill(copy.lesson.position, { n: String(at), total: String(last) })}
              </p>
              <div aria-hidden className="flex flex-1 gap-x-1">
                {steps.slice(1).map((s, i) => (
                  <span key={s.id} className={`h-1 flex-1 rounded-full ${i < at ? "bg-crude" : "bg-rule"}`} />
                ))}
              </div>
            </div>
            {learn && (
              <p className="mt-3 text-base">
                <span className="font-medium">{copy.lesson.goal}</span> {learn}
              </p>
            )}
          </div>
        )}
        {steps.map((s) =>
          alive.includes(s.id) ? (
            <Activity key={s.id} mode={s.id === step.id ? "visible" : "hidden"}>
              {s.node}
              {hasQuiz(s.id) && (
                <Quiz
                  id={s.id}
                  passed={passed(s.id)}
                  gates={s.id === step.id && gated}
                  onPass={() => {
                    if (!passed(s.id)) save({ ...progress, passed: [...progress.passed, s.id] });
                  }}
                />
              )}
            </Activity>
          ) : null,
        )}
        {at === last && end}
      </div>

      {/* WHY sticky: the bar stays at the bottom of the screen, so Next is
          always in view however long the chapter is. */}
      <nav aria-label={copy.lesson.label} className="sticky bottom-0 z-40 border-t border-rule bg-paper/90 backdrop-blur">
        {/* The full list of chapters, opened by the button in the bar. */}
        {listOpen && (
          <div className="absolute inset-x-0 bottom-full max-h-[70svh] overflow-y-auto border-t border-rule bg-paper shadow-lg">
            <ol className="mx-auto max-w-3xl divide-y divide-rule px-4 py-2 sm:px-8">
              {steps.map((s, i) => {
                const locked = i > reached;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      disabled={locked}
                      aria-current={i === at ? "step" : undefined}
                      onClick={() => go(i)}
                      className={`flex w-full items-baseline gap-x-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude ${
                        locked ? "text-muted opacity-60" : "hover:text-crude"
                      }`}
                    >
                      <span className="num w-6 shrink-0 text-sm text-muted">{i === 0 ? "" : i}</span>
                      <span className="flex-1">
                        <span className={`block ${i === at ? "font-semibold" : "font-medium"}`}>
                          {i === 0 ? copy.lesson.start : s.name[mode]}
                        </span>
                        {copy.learn[s.id] && <span className="block text-sm text-muted">{copy.learn[s.id]}</span>}
                      </span>
                      {locked && <span className="shrink-0 text-xs text-muted uppercase">{copy.lesson.lockedShort}</span>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-x-3 px-4 sm:px-8">
          <div className="flex shrink-0 gap-x-2">
            <button type="button" className={BUTTON} disabled={at === 0} onClick={() => go(at - 1)}>
              {copy.lesson.back}
            </button>
            <button
              type="button"
              className={BUTTON}
              aria-expanded={listOpen}
              onClick={() => setListOpen((open) => !open)}
            >
              {listOpen ? copy.lesson.contentsClose : copy.lesson.contents}
            </button>
          </div>

          {/* Wide screens also get a button per chapter; hover shows its name. */}
          <ol className="hidden items-center gap-x-1 xl:flex">
            {steps.map((s, i) => {
              const locked = i > reached;
              const name = nameOf(i);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={locked}
                    aria-current={i === at ? "step" : undefined}
                    aria-label={locked ? fill(copy.lesson.locked, { n: String(i) }) : name}
                    title={locked ? undefined : name}
                    onClick={() => go(i)}
                    className={`num flex h-9 min-w-9 items-center justify-center rounded-full border px-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude ${
                      i === at
                        ? "border-ink bg-ink/10 text-ink"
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

          {/* The one solid button: it says where it goes. Nothing on the last chapter. */}
          {at < last && (
            <button
              type="button"
              className={`${BUTTON_SOLID} min-w-0 ${gated ? "opacity-60" : ""}`}
              onClick={next}
              aria-describedby={nudged && gated ? "next-hint" : undefined}
            >
              <span className="truncate">{fill(copy.lesson.next, { name: steps[at + 1].name[mode] })}</span>
            </button>
          )}
        </div>
        {nudged && gated && (
          <p id="next-hint" role="status" className="pb-2 text-center text-sm text-muted">
            {copy.quiz.unlocks}
          </p>
        )}
      </nav>
    </>
  );
}
