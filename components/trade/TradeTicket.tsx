"use client";
// Where trades are placed: futures (buy or sell) and options (buy only), one
// tab each. The two forms are also shown, switched off, in the instructions.

import { useId, useState } from "react";
import { copy, fill } from "@/lib/copy";
import type { Episode } from "@/lib/episodes";
import { decimal, dollars, usd } from "@/lib/format";
import type { OptionType } from "@/lib/pricing";
import {
  MARGIN_RATE,
  MULTIPLIER,
  expiryFor,
  optionValue,
  strikesAt,
  volAt,
  type Action,
  type Refusal,
  type SimState,
} from "@/lib/sim";
import { useMode } from "../ModeToggle";

export const BUTTON =
  "flex min-h-11 items-center justify-center rounded-full border border-rule px-4 text-sm font-medium text-ink hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude disabled:opacity-50";
export const BUTTON_SOLID =
  "flex min-h-11 items-center justify-center rounded-full border border-ink bg-ink px-4 text-sm font-medium text-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude disabled:opacity-50";

/** For placing a trade: a dark outline, so it stands out without competing with the one solid button. */
export const BUTTON_TRADE = BUTTON.replace("border-rule", "border-ink");
/** A chosen tab or option. Tinted rather than solid, so it never looks like a button to press. */
const CHOSEN = "border-ink bg-ink/10 text-ink";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude";

/** "1 contract" or "3 contracts". */
export const contractCount = (n: number) =>
  n === 1 ? copy.trade.contractOne : fill(copy.trade.contractMany, { n: n.toLocaleString("en-US") });

type Props = {
  episode: Episode;
  state: SimState;
  /** Tries an action; returns why it was refused, if it was. */
  onAction: (action: Action) => Refusal | undefined;
};

/** A whole number typed into a box, or null if it isn't one. */
function parseCount(text: string): number | null {
  const n = Number(text.trim());
  return /^\d+$/.test(text.trim()) && n > 0 ? n : null;
}

function CountInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-muted">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="num mt-1 h-11 w-24 rounded border border-rule bg-paper px-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude"
      />
    </div>
  );
}

/** `moves` is how many moves the game had when the line was written; it is cleared on the next move. */
type Notice = { ok: boolean; message: string; moves: number } | null;

function Status({ notice }: { notice: Notice }) {
  return (
    <p role="status" className={`mt-2 min-h-5 text-sm ${notice?.ok ? "text-gain" : "text-loss"}`}>
      {notice?.message}
    </p>
  );
}

/** Sends a trade and turns the answer into a line of feedback. */
function useSend({ state, onAction }: Props) {
  const text = copy.trade[useMode()];
  const [saved, setNotice] = useState<Notice>(null);
  const moves = state.actions.length;
  function send(action: Action | null) {
    const why = action ? onAction(action) : "badQuantity";
    setNotice(why ? { ok: false, message: text.refused[why], moves } : { ok: true, message: text.placed, moves: moves + 1 });
  }
  // WHY: "Done" should not linger after time has moved on or another trade was made.
  return { notice: saved?.moves === moves ? saved : null, send };
}

export function FuturesForm(props: Props) {
  const text = copy.trade[useMode()];
  const index = props.episode.days[props.state.day].index;
  return (
    <div>
      <p className="mb-3 text-sm leading-relaxed text-muted">
        {fill(text.futuresBody, {
          perPoint: dollars(MULTIPLIER),
          deposit: dollars(index * MULTIPLIER * MARGIN_RATE),
        })}
      </p>
      <FuturesControls {...props} />
    </div>
  );
}

/** The number box with Buy and Sell, without the explanation above it. */
export function FuturesControls(props: Props) {
  const text = copy.trade[useMode()];
  const [count, setCount] = useState("1");
  const { notice, send } = useSend(props);

  function trade(sign: 1 | -1) {
    const n = parseCount(count);
    send(n === null ? null : { kind: "futures", contracts: sign * n });
  }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <CountInput value={count} onChange={setCount} label={text.contracts} />
        <button type="button" className={BUTTON_TRADE} onClick={() => trade(1)}>
          {text.buy}
        </button>
        <button type="button" className={BUTTON_TRADE} onClick={() => trade(-1)}>
          {text.sell}
        </button>
      </div>
      <Status notice={notice} />
    </div>
  );
}

/** `bare` leaves out the explanation, for the instructions, which print it themselves. */
export function OptionsForm({ bare, ...props }: Props & { bare?: boolean }) {
  const { episode, state } = props;
  const mode = useMode();
  const text = copy.trade[mode];
  const [count, setCount] = useState("1");
  const [optionType, setOptionType] = useState<OptionType>("put");
  const [chosenStrike, setChosenStrike] = useState<number | null>(null);
  const { notice, send } = useSend(props);

  const strikes = strikesAt(episode, state.day);
  // The strikes move with the price; fall back to the middle one when the chosen one is gone.
  const strike = chosenStrike !== null && strikes.includes(chosenStrike) ? chosenStrike : strikes[Math.floor(strikes.length / 2)];
  const expiryDay = expiryFor(episode, state.day);
  const vol = volAt(episode, state.day);
  const canPrice = vol !== null && vol > 0;
  const unitPrice = (k: number) => optionValue(episode, state.day, { type: optionType, strike: k, expiryDay });
  const contracts = parseCount(count);

  return (
    <div>
      {!bare && <p className="mb-3 text-sm leading-relaxed text-muted">{text.optionsBody}</p>}
      {canPrice ? (
        <>
          <div role="radiogroup" aria-label={text.optionsTitle} className="flex flex-wrap gap-2">
            {(["put", "call"] as const).map((type) => (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={optionType === type}
                onClick={() => setOptionType(type)}
                className={`flex min-h-11 items-center rounded border px-3 text-sm font-medium ${FOCUS} ${
                  optionType === type ? CHOSEN : "border-rule text-muted hover:border-ink hover:text-ink"
                }`}
              >
                {text[type]}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label={text.strike} className="mt-3">
            <p className="text-sm font-medium text-muted">{text.strike}</p>
            <div className="mt-1 grid grid-cols-5 gap-1.5">
              {strikes.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={strike === k}
                  onClick={() => setChosenStrike(k)}
                  className={`num flex min-h-12 flex-col items-center justify-center rounded border px-1 text-sm ${FOCUS} ${
                    strike === k ? CHOSEN : "border-rule text-ink hover:border-ink"
                  }`}
                >
                  <span className="font-semibold">{k}</span>
                  {/* Plain: what one contract costs in $. Desk: the premium in index points. */}
                  <span className="text-xs opacity-80">
                    {mode === "desk" ? decimal(unitPrice(k), 2) : dollars(unitPrice(k) * MULTIPLIER)}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <CountInput value={count} onChange={setCount} label={text.contracts} />
            <button
              type="button"
              className={BUTTON_TRADE}
              onClick={() => send(contracts === null ? null : { kind: "buyOption", type: optionType, strike, contracts })}
            >
              {text.buyOption}
            </button>
          </div>
          <p className="mt-2 text-sm text-muted">
            {contracts !== null &&
              fill(text.optionCost, {
                amount: usd(Math.round(unitPrice(strike) * contracts * MULTIPLIER * 100) / 100),
                contracts: contractCount(contracts),
                days: String(expiryDay - state.day),
              })}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted">{text.noOptions}</p>
      )}
      <Status notice={notice} />
    </div>
  );
}

/** Step 1 of the trading screen: one tab for futures, one for options. */
export default function TradeTicket(props: Props) {
  const text = copy.trade[useMode()];
  const [tab, setTab] = useState<"futures" | "options">("futures");
  const id = useId();
  const tabs = [
    { key: "futures", label: text.futuresTitle },
    { key: "options", label: text.optionsTitle },
  ] as const;

  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="font-serif text-xl">
        {text.tradeStep}
      </h3>
      <div role="tablist" aria-labelledby={`${id}-title`} className="mt-3 flex border-b border-rule">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`${id}-${key}-tab`}
            aria-selected={tab === key}
            aria-controls={`${id}-${key}`}
            onClick={() => setTab(key)}
            className={`-mb-px min-h-11 border-b-2 px-4 text-sm font-medium ${FOCUS} ${
              tab === key ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {/* Both forms stay mounted, so what was typed in one survives a look at the other. */}
      <div role="tabpanel" id={`${id}-futures`} aria-labelledby={`${id}-futures-tab`} hidden={tab !== "futures"} className="pt-4">
        <FuturesForm {...props} />
      </div>
      <div role="tabpanel" id={`${id}-options`} aria-labelledby={`${id}-options-tab`} hidden={tab !== "options"} className="pt-4">
        <OptionsForm {...props} />
      </div>
    </section>
  );
}
