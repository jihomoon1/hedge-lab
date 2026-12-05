"use client";
// "Guess first": before a chapter shows its chart, the reader is asked to
// guess the number the chart is about. WHY: committing to a guess makes the
// real answer stick far better than just being told it.
//
// A chapter calls usePredict() and hands the result to <Chapter predict=...>.
// Guesses are remembered in this browser, so nobody is asked twice.

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { copy, fill } from "@/lib/copy";
import Slider from "./Slider";
import { BUTTON, BUTTON_SOLID } from "./trade/TradeTicket";

const STORAGE_KEY = "hedge-lab-predict";
/** A guess, or "skipped". */
type Saved = Record<string, number | "skipped">;

let current: Saved | undefined;
const listeners = new Set<() => void>();
const EMPTY: Saved = {};

function read(): Saved {
  if (!current) {
    current = {};
    try {
      const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
      if (saved && typeof saved === "object") {
        for (const [key, value] of Object.entries(saved)) {
          if (value === "skipped" || (typeof value === "number" && Number.isFinite(value))) current[key] = value;
        }
      }
    } catch {
      // Storage can be blocked in private browsing; the guess is then asked again next visit.
    }
  }
  return current;
}

function save(id: string, value: number | "skipped") {
  current = { ...read(), [id]: value };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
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

type Options = {
  /** The question, already filled in with today's numbers. */
  prompt: string;
  min: number;
  max: number;
  step?: number;
  /** Where the slider starts. */
  start: number;
  /** The real answer. */
  answer: number;
  /** Turns a number into text, e.g. $72.50. */
  format: (n: number) => string;
};

export type Prediction = {
  /** The question card, while the reader has not guessed or skipped yet. */
  pending: ReactNode | null;
  /** "You guessed X. The answer is Y.", once they have guessed. */
  result: ReactNode | null;
};

function Card({ id, options }: { id: string; options: Options }) {
  const text = copy.predict;
  const { min, max, step = 1, start, format } = options;
  const [guess, setGuess] = useState(start);
  return (
    <div className="rounded-lg border border-rule p-5 sm:p-8">
      <p className="text-sm font-medium tracking-wide text-crude uppercase">{text.kicker}</p>
      <p className="mt-2 font-serif text-2xl leading-snug text-balance">{options.prompt}</p>
      <p className="mt-2 text-sm text-muted">{text.intro}</p>
      <div className="mt-6">
        <Slider
          label={text.yourGuess}
          display={format(guess)}
          value={guess}
          min={min}
          max={max}
          step={step}
          onChange={setGuess}
          minLabel={format(min)}
          maxLabel={format(max)}
        />
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className={BUTTON_SOLID} onClick={() => save(id, guess)}>
          {text.lock}
        </button>
        <button type="button" className={BUTTON} onClick={() => save(id, "skipped")}>
          {text.skip}
        </button>
      </div>
    </div>
  );
}

export function usePredict(id: string, options: Options): Prediction {
  const saved = useSyncExternalStore(subscribe, read, () => EMPTY)[id];
  if (saved === undefined) return { pending: <Card id={id} options={options} />, result: null };
  if (saved === "skipped") return { pending: null, result: null };

  const text = copy.predict;
  const { answer, format } = options;
  // Compare what is shown, so a guess that reads the same as the answer counts as exact.
  const exact = format(saved) === format(answer);
  const diff = format(Math.abs(saved - answer));
  return {
    pending: null,
    result: (
      <p role="status" className="rounded-lg border border-rule px-4 py-3 text-base">
        {fill(text.result, { guess: format(saved), answer: format(answer) })}{" "}
        <span className="text-muted">
          {exact ? text.exact : fill(saved > answer ? text.high : text.low, { diff })}
        </span>
      </p>
    ),
  };
}
