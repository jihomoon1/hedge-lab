"use client";
// The account in three pieces the trading screen arranges: what it is worth,
// the buttons that move time forward, and what is held.

import { useState } from "react";
import { copy, fill } from "@/lib/copy";
import type { Episode } from "@/lib/episodes";
import { decimal, pct, usd } from "@/lib/format";
import {
  MULTIPLIER,
  PRODUCER_UNITS,
  START_CASH,
  equity,
  freeCash,
  futuresPnl,
  margin,
  positionValue,
  volAt,
  type Action,
  type Refusal,
  type SimState,
} from "@/lib/sim";
import { useMode } from "../ModeToggle";
import { BUTTON, BUTTON_SOLID, contractCount } from "./TradeTicket";

type Base = { episode: Episode; state: SimState };
type OnAction = (action: Action) => Refusal | undefined;

const toneClass = (n: number) => (n > 0 ? "text-gain" : n < 0 ? "text-loss" : "text-ink");

/** The headline number: what the account is worth, and the change since the start. */
export function AccountValue({ episode, state }: Base) {
  const text = copy.trade[useMode()];
  const value = equity(episode, state);
  const change = Math.round((value - START_CASH) * 100) / 100;
  return (
    <div>
      <p className="text-sm font-medium text-muted">{text.accountValue}</p>
      <p className="num mt-1 text-4xl font-semibold">{usd(value)}</p>
      <p className={`num mt-1 text-sm ${toneClass(change)}`}>{fill(text.sinceStart, { amount: usd(change) })}</p>
    </div>
  );
}

/** The producer's game only: the sale being protected, and what it plus the trades are worth today. */
export function SalePanel({ episode, state }: Base) {
  const text = copy.trade[useMode()].goal;
  const sale = Math.round(PRODUCER_UNITS * episode.days[state.day].index * 100) / 100;
  const gains = Math.round((equity(episode, state) - START_CASH) * 100) / 100;
  const fresh = state.actions.length === 0;
  return (
    <div className="rounded-lg border border-rule p-4 text-sm">
      <p className="font-medium text-muted">{text.saleLabel}</p>
      <p className="num mt-1">
        {fill(text.saleValue, { units: PRODUCER_UNITS.toLocaleString("en-US"), value: usd(sale) })}
      </p>
      <p className="mt-3 font-medium text-muted">{text.totalLabel}</p>
      {/* e.g. $200,000.00 sale + ($1,500.00) trading = $198,500.00 */}
      <p className="num mt-1 text-lg font-semibold">{usd(sale + gains)}</p>
      {fresh && (
        <p className="mt-3 leading-relaxed text-muted">
          {fill(text.hint, { contracts: contractCount(PRODUCER_UNITS / MULTIPLIER) })}
        </p>
      )}
    </div>
  );
}

/** Step 2 of the trading screen. The only solid buttons on it: this is what moves the game on. */
export function TimeControls({ onAction }: { onAction: OnAction }) {
  const text = copy.trade[useMode()];
  return (
    // WHY pinned to the bottom of the screen (fixed on phones, sticky on wide
    // screens): this is pressed most often, so it must never scroll out of
    // view, however long the trade form above it gets.
    <section
      aria-labelledby="time-step-title"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-paper/95 px-4 py-3 backdrop-blur lg:sticky lg:z-10 lg:px-0 lg:py-4"
    >
      <h3 id="time-step-title" className="text-sm font-medium lg:font-serif lg:text-xl lg:font-normal">
        {text.timeStep}
      </h3>
      <div className="mt-2 flex gap-3 lg:mt-3">
        <button type="button" className={`${BUTTON_SOLID} flex-1 lg:flex-none`} onClick={() => onAction({ kind: "advance", days: 1 })}>
          {text.nextDay}
        </button>
        <button type="button" className={`${BUTTON_SOLID} flex-1 lg:flex-none`} onClick={() => onAction({ kind: "advance", days: 5 })}>
          {text.nextWeek}
        </button>
      </div>
      <p className="mt-2 hidden text-sm text-muted xl:block">{text.timeHint}</p>
    </section>
  );
}

/** The two time buttons on their own, for the instructions. */
export function TimeControlsPreview() {
  const text = copy.trade[useMode()];
  return (
    <div className="flex gap-3">
      <span className={BUTTON_SOLID}>{text.nextDay}</span>
      <span className={BUTTON_SOLID}>{text.nextWeek}</span>
    </div>
  );
}

/** What is held, the cash behind it, and the way to start over. */
export default function Holdings({ episode, state, onAction, onStartOver }: Base & { onAction: OnAction; onStartOver: () => void }) {
  const mode = useMode();
  const text = copy.trade[mode];
  const [confirming, setConfirming] = useState(false);

  const value = equity(episode, state);
  const deposit = margin(episode, state);
  const index = episode.days[state.day].index;
  const vol = volAt(episode, state.day);

  const stats: { label: string; value: string; loss?: boolean }[] = [
    { label: text.cash, value: usd(state.cash) },
    { label: text.deposit, value: usd(deposit) },
    { label: text.freeCash, value: usd(freeCash(episode, state)), loss: freeCash(episode, state) < 0 },
  ];
  if (mode === "desk") {
    const notional = Math.abs(state.futures.contracts) * index * MULTIPLIER;
    stats.push(
      { label: copy.trade.stats.leverage, value: `${decimal(value > 0 ? notional / value : 0, 2)}×` },
      { label: copy.trade.stats.vol, value: vol === null ? "n/a" : pct(vol) },
      { label: copy.trade.stats.rate, value: pct(episode.days[state.day].rate, 2) },
    );
  }

  const { contracts, entry } = state.futures;
  const pnl = futuresPnl(episode, state);

  return (
    <div className="space-y-6">
      <section>
        <h3 className="font-serif text-xl">{text.positionsTitle}</h3>
        {contracts === 0 && state.options.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{text.nothingHeld}</p>
        ) : (
          <ul className="mt-2 divide-y divide-rule border-y border-rule text-sm">
            {contracts !== 0 && (
              <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span>
                  {fill(contracts > 0 ? text.long : text.short, {
                    n: Math.abs(contracts).toLocaleString("en-US"),
                    count: contractCount(Math.abs(contracts)),
                    entry: decimal(entry, 2),
                  })}
                </span>
                <span className={`num ${toneClass(pnl)}`}>{fill(text.futuresPnl, { amount: usd(pnl) })}</span>
              </li>
            )}
            {state.options.map((option) => (
              <li key={option.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
                <span>
                  <span className="font-medium">
                    {fill(option.type === "call" ? text.optionCall : text.optionPut, {
                      n: option.contracts.toLocaleString("en-US"),
                      strike: String(option.strike),
                    })}
                  </span>
                  <span className="num block text-muted">
                    {fill(text.optionDetail, {
                      paid: usd(option.paid),
                      value: usd(positionValue(episode, state.day, option)),
                      days: String(option.expiryDay - state.day),
                    })}
                  </span>
                </span>
                <button
                  type="button"
                  className={BUTTON}
                  aria-label={`${text.sellBack}: ${fill(option.type === "call" ? text.optionCall : text.optionPut, {
                    n: contractCount(option.contracts),
                    strike: String(option.strike),
                  })}`}
                  onClick={() => onAction({ kind: "sellOption", id: option.id })}
                >
                  {text.sellBack}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>


      <dl className={`divide-y divide-rule border-y border-rule text-sm ${mode === "desk" ? "font-mono" : ""}`}>
        {stats.map((stat) => (
          <div key={stat.label} className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-muted">{stat.label}</dt>
            <dd className={`num ${stat.loss ? "text-loss" : "text-ink"}`}>{stat.value}</dd>
          </div>
        ))}
      </dl>

      <div className="text-sm">
        {confirming ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-muted">{text.giveUpConfirm}</span>
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                setConfirming(false);
                onStartOver();
              }}
            >
              {text.giveUpYes}
            </button>
            <button type="button" className={BUTTON} onClick={() => setConfirming(false)}>
              {text.giveUpNo}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="min-h-11 text-muted underline decoration-1 underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude"
            onClick={() => setConfirming(true)}
          >
            {text.giveUp}
          </button>
        )}
      </div>
    </div>
  );
}
