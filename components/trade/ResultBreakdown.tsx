"use client";
// Two parts of the result screen: the producer's score (how much risk the
// trades removed) and the breakdown of which positions made or lost what.

import { copy, fill } from "@/lib/copy";
import { CONTEXT_DAYS, type Episode } from "@/lib/episodes";
import { decimal, dollars, pct, usd } from "@/lib/format";
import { MULTIPLIER, hedgeScore, type Review, type ReviewItem } from "@/lib/sim";
import { contractCount } from "./TradeTicket";

const tone = (n: number) => (n > 0 ? "text-gain" : n < 0 ? "text-loss" : "");
/** Day 1 is the first day the visitor could trade. */
const dayNumber = (day: number) => String(day - CONTEXT_DAYS + 1);

export function HedgeResult({ episode, review }: { episode: Episode; review: Review }) {
  const text = copy.trade.reveal;
  const score = hedgeScore(episode, review.equity);
  const rows = [
    { who: text.hedgeYou, value: score.total },
    { who: text.hedgeNone, value: score.unhedged },
    { who: text.hedgeLocked, value: score.locked },
  ];
  const values = {
    hedged: usd(score.swingHedged),
    unhedged: usd(score.swingUnhedged),
    cut: pct(Math.abs(score.cut), 0),
    days: String(review.equity.length - 1),
  };
  const same = Math.abs(score.cut) < 0.005;
  const sentence = same ? text.swingSame : score.cut > 0 ? text.swingSmaller : text.swingLarger;
  const verdict =
    score.cut >= 0.7
      ? text.verdictStrong
      : score.cut >= 0.3
        ? text.verdictPartial
        : score.cut >= -0.005
          ? text.verdictWeak
          : text.verdictWorse;

  return (
    <section aria-labelledby="hedge-title">
      <h3 id="hedge-title" className="font-serif text-2xl">
        {text.hedgeTitle}
      </h3>
      <p className="mt-3 text-lg leading-relaxed">
        {fill(sentence, values)} <strong>{verdict}</strong>
      </p>
      {!same && <p className="mt-2 text-sm text-muted">{fill(text.swingMath, values)}</p>}
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-rule text-muted">
              <th scope="col" className="py-2 pr-3 font-medium" />
              <th scope="col" className="py-2 pr-3 text-right font-medium">
                {text.hedgeFinal}
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                {text.hedgeVsStart}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const change = Math.round((row.value - score.locked) * 100) / 100;
              return (
                <tr key={row.who} className="border-b border-rule">
                  <th scope="row" className={`py-2.5 pr-3 ${i === 0 ? "font-semibold" : "font-normal"}`}>
                    {row.who}
                  </th>
                  <td className="num py-2.5 pr-3 text-right">{usd(row.value)}</td>
                  <td className={`num py-2.5 text-right ${tone(change)}`}>{usd(change)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-base leading-relaxed">
        {fill(text.lowPoint, { hedged: usd(score.lowHedged), unhedged: usd(score.lowUnhedged) })}
      </p>
      <p className="mt-3 border-l-2 border-crude pl-3 text-sm leading-relaxed text-muted">{text.hedgeNote}</p>
    </section>
  );
}

export function ReviewSection({ episode, review, blown }: { episode: Episode; review: Review; blown: boolean }) {
  const text = copy.trade.reveal;
  const index = (day: number) => episode.days[day].index;

  const describe = (item: ReviewItem): string => {
    if (item.kind === "futures") {
      return fill(item.contracts > 0 ? text.reviewLong : text.reviewShort, {
        count: contractCount(Math.abs(item.contracts)),
        from: dayNumber(item.fromDay),
        to: dayNumber(item.toDay),
        a: decimal(index(item.fromDay), 2),
        b: decimal(index(item.toDay), 2),
      });
    }
    return fill(text.reviewOption, {
      n: item.contracts.toLocaleString("en-US"),
      type: text.optionType[item.type],
      strike: String(item.strike),
      from: dayNumber(item.boughtDay),
      to: dayNumber(item.endDay),
      paid: usd(item.paid),
      returned: usd(item.returned),
    });
  };

  const why = (item: ReviewItem): string => {
    if (item.kind === "option") {
      return fill(text.reviewWhyOption, {
        paid: usd(item.paid),
        returned: usd(item.returned),
        how: text.reviewHow[item.how],
      });
    }
    const move = index(item.toDay) - index(item.fromDay);
    const rising = move >= 0;
    const long = item.contracts > 0;
    return fill(text.reviewWhyFutures, {
      contracts: contractCount(Math.abs(item.contracts)),
      perPoint: dollars(MULTIPLIER),
      move: decimal(Math.abs(move), 2),
      amount: usd(Math.abs(item.pnl)),
      side: long ? text.reviewBought : text.reviewSold,
      direction: rising ? text.reviewRising : text.reviewFalling,
      effect: long === rising ? text.reviewHelped : text.reviewHurt,
    });
  };

  const items = review.items;
  const best = items.reduce<ReviewItem | null>((a, b) => (b.pnl > (a?.pnl ?? 0) ? b : a), null);
  const worst = items.reduce<ReviewItem | null>((a, b) => (b.pnl < (a?.pnl ?? 0) ? b : a), null);
  const total = Math.round(items.reduce((sum, item) => sum + item.pnl, 0) * 100) / 100;

  return (
    <section aria-labelledby="review-title">
      <h3 id="review-title" className="font-serif text-2xl">
        {text.reviewTitle}
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{text.reviewNone}</p>
      ) : (
        <>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {[
              { label: text.reviewBest, item: best },
              { label: text.reviewWorst, item: worst },
            ].map(
              ({ label, item }) =>
                item && (
                  <div key={label} className="rounded-lg border border-rule p-4">
                    <p className="text-sm font-medium text-muted">{label}</p>
                    <p className={`num mt-1 text-xl font-semibold ${tone(item.pnl)}`}>{usd(item.pnl)}</p>
                    <p className="mt-2 text-sm leading-relaxed">{describe(item)}.</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{why(item)}</p>
                  </div>
                ),
            )}
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-rule text-muted">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {text.reviewWhat}
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    {text.reviewAmount}
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => (
                  <tr key={i} className="border-b border-rule">
                    <td className="py-2 pr-3">{describe(item)}</td>
                    <td className={`num py-2 text-right ${tone(item.pnl)}`}>{usd(item.pnl)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="py-2 pr-3 font-semibold">
                    {text.reviewTotal}
                  </th>
                  <td className={`num py-2 text-right font-semibold ${tone(total)}`}>{usd(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {blown && <p className="mt-2 text-sm text-muted">{text.reviewBlownNote}</p>}
        </>
      )}
    </section>
  );
}
