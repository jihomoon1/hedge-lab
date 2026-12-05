"use client";
// The instruction screens shown before a first game: one short step at a
// time, each with a Continue button. Trading only starts after the last one.

import { useEffect, useRef, useState } from "react";
import { copy, fill } from "@/lib/copy";
import { dollars } from "@/lib/format";
import type { Episode } from "@/lib/episodes";
import { MARGIN_RATE, MULTIPLIER, START_CASH, newGame, type Role } from "@/lib/sim";
import ChartFrame from "../charts/ChartFrame";
import { useMode } from "../ModeToggle";
import { TimeControlsPreview } from "./AccountPanel";
import PriceChart from "./PriceChart";
import RolePicker from "./RolePicker";
import { BUTTON, BUTTON_SOLID, FuturesControls, OptionsForm } from "./TradeTicket";

/** A switched-off copy of a control from the trading screen, shown beside the step that explains it. */
function Preview({ children }: { children: React.ReactNode }) {
  const text = copy.trade[useMode()];
  return (
    <figure className="mt-6">
      <figcaption className="text-sm font-medium text-muted">{text.guide.preview}</figcaption>
      {/* WHY inert: it is a picture of the control, so it must not take clicks or keyboard focus. */}
      <div inert className="mt-2 rounded-lg border border-dashed border-rule p-4 opacity-70 select-none">
        {children}
      </div>
    </figure>
  );
}

const nothing = () => undefined;

type Props = {
  episode: Episode;
  onDone: () => void;
  role: Role;
  /** Left out when the game is already under way and the goal is fixed. */
  onRole?: (role: Role) => void;
};

export default function Guide({ episode, onDone, role, onRole }: Props) {
  const mode = useMode();
  const text = copy.trade[mode];
  // Every game starts with the price at 100, so that is the deposit quoted here.
  const deposit = dollars(100 * MULTIPLIER * MARGIN_RATE);
  const state = newGame();
  const steps = [
    {
      title: text.guide.setupTitle,
      body: fill(text.intro, { cash: dollars(START_CASH) }),
      preview: (
        <ChartFrame title={text.chartTitleStart} footnote={text.chartFootnote} height="h-48 sm:h-56">
          <PriceChart episode={episode} day={state.day} trades={[]} />
        </ChartFrame>
      ),
    },
    {
      title: text.futuresTitle,
      body: fill(text.futuresBody, { perPoint: dollars(MULTIPLIER), deposit }),
      preview: <FuturesControls episode={episode} state={state} onAction={nothing} />,
    },
    {
      title: text.optionsTitle,
      body: text.optionsBody,
      preview: <OptionsForm episode={episode} state={state} onAction={nothing} bare />,
    },
    { title: text.guide.timeTitle, body: text.guide.timeBody, preview: <TimeControlsPreview /> },
    // The last step is a real choice, not a preview.
    ...(onRole ? [{ title: text.goal.title, body: text.goal.body, preview: null }] : []),
  ];
  const [at, setAt] = useState(0);
  const last = at === steps.length - 1;

  // WHY: after Continue, keyboard and screen-reader users should land on the
  // new step's heading, not stay on a button whose meaning just changed.
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [at]);
  function go(to: number) {
    moved.current = true;
    setAt(to);
  }

  return (
    <section aria-labelledby="guide-title" className="max-w-2xl">
      <p className="text-sm font-medium tracking-wide text-muted uppercase">
        {fill(copy.guide.step, { n: String(at + 1), total: String(steps.length) })}
      </p>
      <h2 id="guide-title" ref={heading} tabIndex={-1} className="mt-2 font-serif text-2xl outline-none sm:text-3xl">
        {steps[at].title}
      </h2>
      <p className="mt-4 text-lg leading-relaxed">{steps[at].body}</p>
      {steps[at].preview ? (
        <Preview>{steps[at].preview}</Preview>
      ) : (
        onRole && (
          <div className="mt-6">
            <RolePicker role={role} onChange={onRole} />
          </div>
        )
      )}
      <div className="mt-8 flex flex-wrap gap-3">
        {at > 0 && (
          <button type="button" className={BUTTON} onClick={() => go(at - 1)}>
            {copy.guide.back}
          </button>
        )}
        <button type="button" className={BUTTON_SOLID} onClick={() => (last ? onDone() : go(at + 1))}>
          {last ? copy.guide.done : copy.guide.next}
        </button>
      </div>
    </section>
  );
}
