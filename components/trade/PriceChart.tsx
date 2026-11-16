"use client";
// The chart a visitor trades from: the price index up to today, with the days
// before their start shaded and their trades marked. No dates, on purpose.

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { copy, fill } from "@/lib/copy";
import { CONTEXT_DAYS, type Episode } from "@/lib/episodes";
import { decimal } from "@/lib/format";
import type { Trade } from "@/lib/sim";
import { axisLine, axisTick, TooltipBox } from "../charts/parts";

type Row = { n: number; index: number };

/** A triangle pointing up for a buy and down for a sell, so color is not the only cue. */
export function TradeMark({ cx, cy, up }: { cx?: number; cy?: number; up: boolean }) {
  if (cx === undefined || cy === undefined) return null;
  const s = 6;
  const points = up
    ? `${cx},${cy - s} ${cx - s},${cy + s} ${cx + s},${cy + s}`
    : `${cx},${cy + s} ${cx - s},${cy - s} ${cx + s},${cy - s}`;
  return (
    <polygon
      points={points}
      fill={up ? "var(--gain)" : "var(--loss)"}
      stroke="var(--paper)"
      strokeWidth={1.5}
    />
  );
}

/** True when a trade is a purchase (of futures or an option). */
export const isBuy = (trade: Trade) =>
  trade.action.kind === "buyOption" || (trade.action.kind === "futures" && trade.action.contracts > 0);

type HoverProps = { active?: boolean; payload?: readonly { payload?: Row }[] };

function Hover({ active, payload }: HoverProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const text = copy.trade;
  const title =
    row.n >= 1 ? fill(text.tooltipDay, { day: String(row.n) }) : fill(text.tooltipBefore, { n: String(1 - row.n) });
  return <TooltipBox title={title} rows={[[text.tooltipIndex, decimal(row.index, 2)]]} />;
}

export default function PriceChart({ episode, day, trades }: { episode: Episode; day: number; trades: Trade[] }) {
  // Day 1 is the first playable day; the context days before it count down to 0.
  const number = (i: number) => i - CONTEXT_DAYS + 1;
  const rows: Row[] = episode.days.slice(0, day + 1).map((d, i) => ({ n: number(i), index: d.index }));
  const last = number(episode.days.length - 1);

  const values = rows.map((r) => r.index);
  const low = Math.floor(Math.min(...values, 90) / 10) * 10;
  const high = Math.ceil(Math.max(...values, 110) / 10) * 10;

  return (
    <div
      role="img"
      aria-label={fill(copy.trade.chartLabel, { from: String(number(0)), to: String(number(day)) })}
      className="h-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 14, right: 14, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--rule)" vertical={false} />
          <XAxis
            dataKey="n"
            type="number"
            // The axis covers the whole episode, so the empty space shows how much time is left.
            domain={[number(0), last]}
            ticks={[1, 50, 100, 150, 200].filter((t) => t <= last)}
            tick={axisTick}
            axisLine={axisLine}
            tickLine={false}
            tickFormatter={(n: number) => `${copy.trade.axisDay} ${n}`}
          />
          <YAxis
            domain={[low, high]}
            width={40}
            tick={axisTick}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <ReferenceArea x1={number(0)} x2={1} fill="var(--muted)" fillOpacity={0.1} stroke="none" />
          <Tooltip content={<Hover />} isAnimationActive={false} />
          <Line
            dataKey="index"
            stroke="var(--crude)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          {trades.map((trade, i) => (
            <ReferenceDot
              key={i}
              x={number(trade.day)}
              y={episode.days[trade.day].index}
              shape={<TradeMark up={isBuy(trade)} />}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
