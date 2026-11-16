"use client";
// Where trades are placed: futures (buy or sell) and options (buy only).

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

export default function TradeTicket({ episode, state, onAction }: Props) {
  const mode = useMode();
  const text = copy.trade[mode];
  const index = episode.days[state.day].index;

  const [futuresCount, setFuturesCount] = useState("1");
  const [optionCount, setOptionCount] = useState("1");
  const [optionType, setOptionType] = useState<OptionType>("put");
  const [chosenStrike, setChosenStrike] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ where: "futures" | "options"; why: Refusal } | null>(null);

  const strikes = strikesAt(episode, state.day);
  // The strikes move with the price; fall back to the middle one when the chosen one is gone.
  const strike = chosenStrike !== null && strikes.includes(chosenStrike) ? chosenStrike : strikes[Math.floor(strikes.length / 2)];
  const expiryDay = expiryFor(episode, state.day);
  const vol = volAt(episode, state.day);
  const canPrice = vol !== null && vol > 0;
  const unitPrice = (k: number) => optionValue(episode, state.day, { type: optionType, strike: k, expiryDay });
  const optionContracts = parseCount(optionCount);

  function send(where: "futures" | "options", action: Action | null) {
    const why = action ? onAction(action) : "badQuantity";
    setNotice(why ? { where, why } : null);
  }

  function tradeFutures(sign: 1 | -1) {
    const n = parseCount(futuresCount);
    send("futures", n === null ? null : { kind: "futures", contracts: sign * n });
  }

  const radioGroup = useId();

  return (
    <div className="space-y-8">
      <section aria-labelledby={`${radioGroup}-futures`}>
        <h3 id={`${radioGroup}-futures`} className="font-serif text-xl">
          {text.futuresTitle}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          {fill(text.futuresBody, {
            perPoint: dollars(MULTIPLIER),
            deposit: dollars(index * MULTIPLIER * MARGIN_RATE),
          })}
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <CountInput value={futuresCount} onChange={setFuturesCount} label={text.contracts} />
          <button type="button" className={BUTTON_SOLID} onClick={() => tradeFutures(1)}>
            {text.buy}
          </button>
          <button type="button" className={BUTTON} onClick={() => tradeFutures(-1)}>
            {text.sell}
          </button>
        </div>
        <p role="status" className="mt-2 min-h-5 text-sm text-loss">
          {notice?.where === "futures" && text.refused[notice.why]}
        </p>
      </section>

      <section aria-labelledby={`${radioGroup}-options`}>
        <h3 id={`${radioGroup}-options`} className="font-serif text-xl">
          {text.optionsTitle}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">{text.optionsBody}</p>
        {canPrice ? (
          <>
            <div role="radiogroup" aria-label={text.optionsTitle} className="mt-3 flex flex-wrap gap-2">
              {(["put", "call"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={optionType === type}
                  onClick={() => setOptionType(type)}
                  className={optionType === type ? BUTTON_SOLID : BUTTON}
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
                    className={`num flex min-h-14 flex-col items-center justify-center rounded border px-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude ${
                      strike === k ? "border-ink bg-ink text-paper" : "border-rule text-ink hover:border-ink"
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
              <CountInput value={optionCount} onChange={setOptionCount} label={text.contracts} />
              <button
                type="button"
                className={BUTTON_SOLID}
                onClick={() =>
                  send(
                    "options",
                    optionContracts === null
                      ? null
                      : { kind: "buyOption", type: optionType, strike, contracts: optionContracts },
                  )
                }
              >
                {text.buyOption}
              </button>
            </div>
            <p className="mt-2 text-sm text-muted">
              {optionContracts !== null &&
                fill(text.optionCost, {
                  amount: usd(Math.round(unitPrice(strike) * optionContracts * MULTIPLIER * 100) / 100),
                  contracts: contractCount(optionContracts),
                  days: String(expiryDay - state.day),
                })}
            </p>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">{text.noOptions}</p>
        )}
        <p role="status" className="mt-2 min-h-5 text-sm text-loss">
          {notice?.where === "options" && text.refused[notice.why]}
        </p>
      </section>
    </div>
  );
}
