"use client";
// The end of a game: what the market really was, the real chart with the
// visitor's trades on it, the score, and what the simulator leaves out.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { copy, fill } from "@/lib/copy";
import { CONTEXT_DAYS, episodeLetter, type Episode } from "@/lib/episodes";
import { decimal, longDate, pct, price, shortDate, signedPct, usd } from "@/lib/format";
import { PRODUCER_UNITS, START_CASH, review as reviewGame, score, type Role, type SimState, type Trade } from "@/lib/sim";
import { EPISODE_SOURCES } from "@/lib/sources";
import { GAME_PARAM, encodeGame } from "@/lib/simShare";
import ChartFrame from "../charts/ChartFrame";
import { axisLine, axisTick, TooltipBox } from "../charts/parts";
import { isBuy, TradeMark } from "./PriceChart";
import { HedgeResult, ReviewSection } from "./ResultBreakdown";
import { BUTTON, BUTTON_SOLID, contractCount } from "./TradeTicket";

const SYMBOL = { oil: "CL=F", corn: "ZC=F", wheat: "ZW=F", gas: "NG=F" } as const;

/** The real price in dollars: corn and wheat are quoted in cents a bushel, oil and gas already in dollars. */
const dollarsOf = (episode: Episode, close: number) =>
  episode.commodity === "corn" || episode.commodity === "wheat" ? close / 100 : close;

type Row = { t: number; d: string; p: number };
type HoverProps = { active?: boolean; payload?: readonly { payload?: Row }[] };

function Hover({ active, payload }: HoverProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return <TooltipBox title={shortDate(row.d)} rows={[[copy.trade.tooltipIndex, price(row.p)]]} />;
}

const time = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`);

function RealChart({ episode, trades }: { episode: Episode; trades: Trade[] }) {
  const rows: Row[] = episode.days.map((d) => ({ t: time(d.date), d: d.date, p: dollarsOf(episode, d.close) }));
  // One tick every other month, on the first trading day of that month.
  const ticks = rows.filter((r, i) => i > 0 && r.d.slice(5, 7) !== rows[i - 1].d.slice(5, 7) && Number(r.d.slice(5, 7)) % 2 === 1).map((r) => r.t);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={rows} margin={{ top: 14, right: 14, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--rule)" vertical={false} />
        <XAxis
          dataKey="t"
          type="number"
          domain={[rows[0].t, rows[rows.length - 1].t]}
          ticks={ticks}
          tick={axisTick}
          axisLine={axisLine}
          tickLine={false}
          tickFormatter={(t: number) =>
            new Date(t).toLocaleDateString("en-US", { timeZone: "UTC", month: "short" })
          }
        />
        <YAxis
          width={46}
          tick={axisTick}
          axisLine={false}
          tickLine={false}
          tickFormatter={(p: number) => `$${p}`}
          domain={[0, "auto"]}
        />
        <ReferenceArea x1={rows[0].t} x2={rows[CONTEXT_DAYS].t} fill="var(--muted)" fillOpacity={0.1} stroke="none" />
        {episode.days
          .filter((d) => d.roll)
          .map((d) => (
            <ReferenceLine key={d.date} x={time(d.date)} stroke="var(--muted)" strokeDasharray="1 4" />
          ))}
        <Tooltip content={<Hover />} isAnimationActive={false} />
        <Line dataKey="p" stroke="var(--crude)" strokeWidth={2} dot={false} isAnimationActive={false} />
        {trades.map((trade, i) => (
          <ReferenceDot
            key={i}
            x={rows[trade.day].t}
            y={rows[trade.day].p}
            shape={<TradeMark up={isBuy(trade)} />}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

type Props = {
  episode: Episode;
  state: SimState;
  /** The goal the game was played with. */
  role: Role;
  /** True when this result came from someone's link rather than this browser's game. */
  shared: boolean;
  onPlayAgain: () => void;
};

export default function Reveal({ episode, state, role, shared, onPlayAgain }: Props) {
  const text = copy.trade.reveal;
  const days = episode.days;
  const dollar = (close: number) => price(dollarsOf(episode, close));

  const high = days.reduce((a, b) => (b.close > a.close ? b : a));
  const low = days.reduce((a, b) => (b.close < a.close ? b : a));
  const values = {
    commodity: text.commodity[episode.commodity],
    year: String(episode.year),
    start: dollar(days[0].close),
    end: dollar(days[days.length - 1].close),
    high: dollar(high.close),
    highDate: longDate(high.date),
    low: dollar(low.close),
    lowDate: longDate(low.date),
    symbol: SYMBOL[episode.commodity],
  };

  const review = reviewGame(episode, state.actions);
  const sources = EPISODE_SOURCES[episode.id];
  const result = score(episode, state);
  const ahead = Math.round((result.result - result.buyHold) * 100) / 100;
  const rows = [
    { who: text.you, final: result.final, change: result.result, pct: result.resultPct },
    { who: text.nothing, final: START_CASH, change: 0, pct: 0 },
    { who: text.buyHold, final: START_CASH + result.buyHold, change: result.buyHold, pct: result.buyHoldPct },
  ];

  // Copy link -----------------------------------------------------------------
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  async function copyLink() {
    const { origin, pathname } = window.location;
    const link = `${origin}${pathname}?${GAME_PARAM}=${encodeGame(episode.id, state.actions, role)}`;
    try {
      await navigator.clipboard.writeText(link);
      setManualLink(null);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard access: show the link so it can be copied by hand.
      setManualLink(link);
    }
  }

  function describe(trade: Trade): string {
    const action = trade.action;
    if (action.kind === "futures") {
      return fill(text.tradeFutures, {
        side: action.contracts > 0 ? copy.trade.tradeBuy : copy.trade.tradeSell,
        count: contractCount(Math.abs(action.contracts)),
        index: decimal(days[trade.day].index, 2),
      });
    }
    if (action.kind === "buyOption") {
      return fill(text.tradeOption, {
        n: action.contracts.toLocaleString("en-US"),
        type: text.optionType[action.type],
        strike: String(action.strike),
        cost: usd(-trade.cash),
      });
    }
    return fill(text.tradeSellOption, { cost: usd(trade.cash) });
  }

  const letter = episodeLetter(episode.id);

  return (
    <div className="mx-auto max-w-4xl space-y-12">
      <header>
        {shared && <p className="mb-3 text-sm font-medium text-muted">{text.sharedBanner}</p>}
        <p className="text-sm font-medium tracking-wide text-muted uppercase">
          {fill(copy.trade.episodeLabel, { letter })}
          {" · "}
          {state.status === "blown" ? text.blown : text.finished}
        </p>
        <h2 className="mt-2 font-serif text-3xl leading-tight text-balance sm:text-4xl">
          {fill(text.itWas, values)}
        </h2>
        {state.status === "blown" && (
          <p className="mt-4 text-lg leading-relaxed">
            {fill(role === "producer" ? text.blownProducer : text.blownBody, {
              day: String(state.day - CONTEXT_DAYS + 1),
              units: PRODUCER_UNITS.toLocaleString("en-US"),
            })}
          </p>
        )}
        <p className="mt-4 text-lg leading-relaxed">{fill(text.story[episode.id], values)}</p>
        {sources.length > 0 && (
          <div className="mt-3 text-sm text-muted">
            <p className="font-medium">{text.sourcesTitle}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-1 underline-offset-4 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude"
                  >
                    {source.title}
                  </a>
                  {`, ${source.publisher}`}
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <div>
        <ChartFrame
          title={fill(text.chartTitle, { ...values, commodity: capitalize(values.commodity) })}
          footnote={fill(text.chartFootnote, values)}
          height="h-72 sm:h-96"
        >
          <RealChart episode={episode} trades={state.trades} />
        </ChartFrame>
        {episode.omitted.map((day) => (
          <p key={day.date} className="mt-2 text-xs text-muted">
            {fill(text.omitted, { date: longDate(day.date), close: price(day.close) })}
          </p>
        ))}
      </div>

      {role === "producer" && <HedgeResult episode={episode} review={review} />}

      <section aria-labelledby="score-title" hidden={role === "producer"}>
        <h3 id="score-title" className="font-serif text-2xl">
          {text.scoreTitle}
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-rule text-muted">
                <th scope="col" className="py-2 pr-3 font-medium" />
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  {text.final}
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  {text.result}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.who} className="border-b border-rule">
                  <th scope="row" className={`py-2.5 pr-3 ${i === 0 ? "font-semibold" : "font-normal"}`}>
                    {row.who}
                  </th>
                  <td className="num py-2.5 pr-3 text-right">{usd(row.final)}</td>
                  <td
                    className={`num py-2.5 text-right ${
                      row.change > 0 ? "text-gain" : row.change < 0 ? "text-loss" : ""
                    }`}
                  >
                    {usd(row.change)}
                    <span className="block text-xs">{row.pct === 0 ? pct(0) : signedPct(row.pct)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-lg">
          {ahead > 0
            ? fill(text.beat, { amount: usd(ahead) })
            : ahead < 0
              ? fill(text.behind, { amount: usd(-ahead) })
              : text.level}
        </p>
      </section>

      <ReviewSection episode={episode} review={review} blown={state.status === "blown"} />

      <section aria-labelledby="trades-title">
        <h3 id="trades-title" className="font-serif text-2xl">
          {text.tradesTitle}
        </h3>
        {state.trades.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{text.noTrades}</p>
        ) : (
          <ol className="mt-2 divide-y divide-rule border-y border-rule text-sm">
            {state.trades.map((trade, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2">
                <span>{describe(trade)}</span>
                <span className="text-muted">{longDate(days[trade.day].date)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="limits-title">
        <h3 id="limits-title" className="font-serif text-2xl">
          {text.limitsTitle}
        </h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
          {text.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {shared ? (
          <Link href="/trade" className={BUTTON_SOLID}>
            {text.playOwn}
          </Link>
        ) : (
          <>
            <button type="button" className={BUTTON_SOLID} onClick={onPlayAgain}>
              {text.again}
            </button>
            <button type="button" className={BUTTON} onClick={copyLink}>
              {text.share}
            </button>
          </>
        )}
        <span role="status" className="text-sm text-muted">
          {copied && text.copied}
        </span>
      </div>
      {manualLink && (
        <p className="text-sm break-all text-muted">
          {text.copyFailed} <span className="num text-ink">{manualLink}</span>
        </p>
      )}
    </div>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
