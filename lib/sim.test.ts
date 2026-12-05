import { describe, expect, it } from "vitest";
import { CONTEXT_DAYS, getEpisode, EPISODE_IDS, type Episode } from "./episodes";
import { black76Call, black76Put, realizedVol } from "./pricing";
import {
  START_CASH,
  apply,
  equity,
  expiryFor,
  freeCash,
  futuresPnl,
  margin,
  PRODUCER_UNITS,
  hedgeScore,
  newGame,
  optionValue,
  replay,
  review,
  score,
  strikesAt,
  volAt,
  type Action,
  type SimState,
} from "./sim";

/**
 * A made-up episode. The 30 context days wobble between 99 and 101 so there is
 * a vol to price options with; `playable` is the index from the first playable
 * day on, and must start at 100.
 */
function episode(playable: number[], rate = 0): Episode {
  const context = Array.from({ length: CONTEXT_DAYS }, (_, i) => (i % 2 === 0 ? 99 : 101));
  const days = [...context, ...playable].map((index, i) => ({
    date: `day-${i}`,
    close: index,
    index,
    roll: false,
    rate,
  }));
  return { id: "corn-2012", commodity: "corn", year: 2012, days, omitted: [] };
}

/** Apply actions in order, failing the test if any is refused. */
function run(ep: Episode, actions: Action[], from: SimState = newGame()): SimState {
  let state = from;
  for (const action of actions) {
    const result = apply(ep, state, action);
    expect(result.refused, `refused ${JSON.stringify(action)}`).toBeUndefined();
    state = result.state;
  }
  return state;
}

const day: Action = { kind: "advance", days: 1 };
const week: Action = { kind: "advance", days: 5 };
const futures = (contracts: number): Action => ({ kind: "futures", contracts });

describe("futures", () => {
  it("sets aside a 10% deposit and settles gains and losses every day", () => {
    const ep = episode([100, 97, 97]);
    let s = run(ep, [futures(2)]);
    // 2 × 100 × $1,000 × 10% = $20,000
    expect(margin(ep, s)).toBe(20_000);
    expect(freeCash(ep, s)).toBe(80_000);
    expect(s.cash).toBe(START_CASH); // opening a position costs nothing

    s = run(ep, [day], s);
    // 2 × (97 − 100) × $1,000 = −$6,000
    expect(s.cash).toBe(94_000);
    expect(futuresPnl(ep, s)).toBe(-6_000);
    expect(equity(ep, s)).toBe(94_000);
  });

  it("a short position gains when the index falls", () => {
    const ep = episode([100, 95, 95]);
    const s = run(ep, [futures(-3), day]);
    // −3 × (95 − 100) × $1,000 = +$15,000
    expect(s.cash).toBe(115_000);
  });

  it("refuses a position whose deposit is more than the cash", () => {
    const ep = episode([100, 100]);
    // 10 contracts need exactly $100,000; 11 need $110,000.
    expect(apply(ep, newGame(), futures(10)).refused).toBeUndefined();
    expect(apply(ep, newGame(), futures(11)).refused).toBe("noCash");
    expect(apply(ep, newGame(), futures(-11)).refused).toBe("noCash");
  });

  it("always allows cutting a position back, even with no free cash", () => {
    const ep = episode([100, 99, 99]);
    let s = run(ep, [futures(10), day]);
    // Lost 10 × 1 × $1,000 = $10,000; the deposit on 10 contracts at 99 is $99,000.
    expect(s.cash).toBe(90_000);
    expect(freeCash(ep, s)).toBe(-9_000);
    expect(apply(ep, s, futures(1)).refused).toBe("noCash");
    s = run(ep, [futures(-4)], s);
    expect(s.futures.contracts).toBe(6);
  });

  it("allows flipping from long to short when the new deposit fits", () => {
    const ep = episode([100, 100]);
    const s = run(ep, [futures(1), futures(-2)]);
    expect(s.futures).toEqual({ contracts: -1, entry: 100 });
  });

  it("averages the entry price when adding, and keeps it when reducing", () => {
    const ep = episode([100, 110, 120, 120]);
    let s = run(ep, [futures(1), day, futures(1)]);
    expect(s.futures).toEqual({ contracts: 2, entry: 105 });
    s = run(ep, [day, futures(-1)], s);
    expect(s.futures).toEqual({ contracts: 1, entry: 105 });
  });

  it("refuses zero, fractional and absurd quantities", () => {
    const ep = episode([100, 100]);
    for (const n of [0, 1.5, NaN, 1001, -1001]) {
      expect(apply(ep, newGame(), futures(n)).refused).toBe("badQuantity");
    }
  });
});

describe("time", () => {
  it("'next week' is the same as five 'next day' clicks", () => {
    const ep = episode([100, 101, 99, 104, 96, 103, 103]);
    const byWeek = run(ep, [futures(2), week]);
    const byDay = run(ep, [futures(2), day, day, day, day, day]);
    expect(byWeek.day).toBe(byDay.day);
    expect(byWeek.cash).toBe(byDay.cash);
    expect(byWeek.status).toBe("playing");
  });

  it("stops at the last day, closes futures and finishes", () => {
    const ep = episode([100, 102, 104]);
    const s = run(ep, [futures(1), week]);
    expect(s.day).toBe(ep.days.length - 1);
    expect(s.status).toBe("finished");
    expect(s.futures.contracts).toBe(0);
    // 1 × (104 − 100) × $1,000 = +$4,000
    expect(s.cash).toBe(104_000);
  });

  it("refuses every action once the episode is over", () => {
    const ep = episode([100, 102]);
    const s = run(ep, [day]);
    expect(s.status).toBe("finished");
    for (const action of [day, week, futures(1)]) {
      const result = apply(ep, s, action);
      expect(result.refused).toBe("notPlaying");
      expect(result.state).toBe(s);
    }
  });

  it("blows up the account when losses reach everything, and stops there", () => {
    // 10 contracts lose $10,000 a point: a 10-point fall is the whole $100,000.
    const ep = episode([100, 95, 90, 120, 130]);
    const s = run(ep, [futures(10), week]);
    expect(s.status).toBe("blown");
    expect(s.day).toBe(CONTEXT_DAYS + 2); // it does not ride the recovery
    expect(s.cash).toBe(0);
    expect(s.futures.contracts).toBe(0);
    expect(equity(ep, s)).toBe(0);
    expect(apply(ep, s, day).refused).toBe("notPlaying");
  });

  it("never shows less than zero, even when a gap takes the account past it", () => {
    const ep = episode([100, 80, 80]);
    const s = run(ep, [futures(10), day]);
    expect(s.status).toBe("blown");
    expect(s.cash).toBe(0);
  });
});

describe("options", () => {
  const flat = Array.from({ length: 80 }, () => 100);

  it("offers five whole-number strikes from 90% to 110% of the index", () => {
    expect(strikesAt(episode([100, 100]), CONTEXT_DAYS)).toEqual([90, 95, 100, 105, 110]);
    const ep = episode([100, 87.3, 87.3]);
    // 87.3 × 0.90 = 78.57 → 79; × 0.95 = 82.94 → 83; 87; × 1.05 = 91.67 → 92; × 1.10 = 96.03 → 96
    expect(strikesAt(ep, CONTEXT_DAYS + 1)).toEqual([79, 83, 87, 92, 96]);
  });

  it("prices with Black-76 from the 30-day realized vol and the day's rate", () => {
    const ep = episode(flat, 0.03);
    const vol = volAt(ep, CONTEXT_DAYS)!;
    expect(vol).toBe(realizedVol(ep.days.slice(0, CONTEXT_DAYS + 1).map((d) => ({ close: d.index }))));
    expect(vol).toBeGreaterThan(0);
    const expiryDay = expiryFor(ep, CONTEXT_DAYS);
    expect(expiryDay).toBe(CONTEXT_DAYS + 63);
    expect(optionValue(ep, CONTEXT_DAYS, { type: "call", strike: 105, expiryDay })).toBe(
      black76Call(100, 105, vol, 63 / 252, 0.03),
    );
    expect(optionValue(ep, CONTEXT_DAYS, { type: "put", strike: 95, expiryDay })).toBe(
      black76Put(100, 95, vol, 63 / 252, 0.03),
    );
  });

  it("takes the premium from cash and counts the option in the account value", () => {
    const ep = episode(flat);
    const s = run(ep, [{ kind: "buyOption", type: "call", strike: 100, contracts: 2 }]);
    const [option] = s.options;
    expect(option.paid).toBeGreaterThan(0);
    expect(s.cash).toBe(Math.round((START_CASH - option.paid) * 100) / 100);
    // Bought and valued at the same price: the account is worth what it was.
    expect(equity(ep, s)).toBe(START_CASH);
  });

  it("pays a call its worth at expiry and removes it", () => {
    const path = [...Array.from({ length: 63 }, () => 100), 112, 112];
    const ep = episode(path);
    let s = run(ep, [{ kind: "buyOption", type: "call", strike: 100, contracts: 1 }]);
    const paid = s.options[0].paid;
    for (let i = 0; i < 63; i++) s = run(ep, [day], s);
    expect(s.options).toEqual([]);
    // (112 − 100) × 1,000 = $12,000
    expect(s.cash).toBe(Math.round((START_CASH - paid + 12_000) * 100) / 100);
  });

  it("pays nothing for a put that ends above its strike", () => {
    const path = [...Array.from({ length: 63 }, () => 100), 112, 112];
    const ep = episode(path);
    let s = run(ep, [{ kind: "buyOption", type: "put", strike: 95, contracts: 3 }]);
    const cashAfterBuying = s.cash;
    for (let i = 0; i < 63; i++) s = run(ep, [day], s);
    expect(s.options).toEqual([]);
    expect(s.cash).toBe(cashAfterBuying);
  });

  it("caps expiry at the last day and settles there", () => {
    const ep = episode([100, 100, 100, 108]);
    expect(expiryFor(ep, CONTEXT_DAYS)).toBe(ep.days.length - 1);
    let s = run(ep, [{ kind: "buyOption", type: "call", strike: 100, contracts: 1 }]);
    const paid = s.options[0].paid;
    s = run(ep, [week], s);
    expect(s.status).toBe("finished");
    expect(s.options).toEqual([]);
    expect(s.cash).toBe(Math.round((START_CASH - paid + 8_000) * 100) / 100);
  });

  it("sells back at the model price, once", () => {
    const ep = episode([100, 106, 106, ...flat]);
    let s = run(ep, [{ kind: "buyOption", type: "call", strike: 100, contracts: 1 }, day]);
    const option = s.options[0];
    const worth = Math.round(optionValue(ep, s.day, option) * 1_000 * 100) / 100;
    expect(worth).toBeGreaterThan(option.paid); // the index rose
    const cashBefore = s.cash;
    s = run(ep, [{ kind: "sellOption", id: option.id }], s);
    expect(s.cash).toBe(Math.round((cashBefore + worth) * 100) / 100);
    expect(s.options).toEqual([]);
    expect(apply(ep, s, { kind: "sellOption", id: option.id }).refused).toBe("noSuchOption");
  });

  it("refuses a strike that is not on offer, bad quantities, and a cost beyond free cash", () => {
    const ep = episode(flat);
    const buy = (strike: number, contracts: number): Action => ({ kind: "buyOption", type: "put", strike, contracts });
    expect(apply(ep, newGame(), buy(97, 1)).refused).toBe("badStrike");
    expect(apply(ep, newGame(), buy(100, 0)).refused).toBe("badQuantity");
    expect(apply(ep, newGame(), buy(100, 2.5)).refused).toBe("badQuantity");
    expect(apply(ep, newGame(), buy(100, 1000)).refused).toBe("noCash");
    // The deposit on futures is not available for premiums.
    const tied = run(ep, [futures(10)]);
    expect(freeCash(ep, tied)).toBe(0);
    expect(apply(ep, tied, buy(100, 1)).refused).toBe("noCash");
  });

  it("refuses to sell options when there is no vol to price them with", () => {
    const days = Array.from({ length: CONTEXT_DAYS + 3 }, (_, i) => ({
      date: `day-${i}`, close: 100, index: 100, roll: false, rate: 0,
    }));
    const ep: Episode = { id: "corn-2012", commodity: "corn", year: 2012, days, omitted: [] };
    expect(apply(ep, newGame(), { kind: "buyOption", type: "call", strike: 100, contracts: 1 }).refused).toBe("noVol");
  });

  it("a bought put caps the loss on a long futures position", () => {
    const path = [100, ...Array.from({ length: 62 }, () => 100), 60, 60];
    const ep = episode(path);
    let s = run(ep, [futures(1), { kind: "buyOption", type: "put", strike: 100, contracts: 1 }]);
    const paid = s.options[0].paid;
    for (let i = 0; i < 63; i++) s = run(ep, [day], s);
    // Futures lost 40 × $1,000; the put paid 40 × $1,000. Only the premium is gone.
    expect(equity(ep, s)).toBe(Math.round((START_CASH - paid) * 100) / 100);
  });
});

describe("replay and score", () => {
  it("replaying the recorded actions rebuilds the same game", () => {
    const ep = getEpisode("corn-2012");
    const actions: Action[] = [
      futures(2),
      week,
      { kind: "buyOption", type: "put", strike: strikesAt(ep, CONTEXT_DAYS + 5)[1], contracts: 1 },
      week,
      futures(-3),
      day,
      { kind: "sellOption", id: 1 },
      week,
    ];
    const played = run(ep, actions);
    expect(played.actions).toEqual(actions);
    const again = replay(ep, played.actions);
    expect(again.refused).toBeUndefined();
    expect(again.state).toEqual(played);
    expect(played.trades.map((t) => t.day)).toEqual([30, 35, 40, 41]);
  });

  it("daily settlements add up exactly to the gain shown on the position", () => {
    const ep = getEpisode("corn-2012");
    let s = run(ep, [futures(3)]);
    for (let i = 0; i < 20; i++) {
      s = run(ep, [week], s);
      expect(Math.round((s.cash - START_CASH) * 100) / 100).toBe(futuresPnl(ep, s));
    }
  });

  it("stops at the first refused action", () => {
    const ep = episode([100, 100]);
    const result = replay(ep, [futures(5), futures(50), day]);
    expect(result.refused).toBe("noCash");
    expect(result.state.futures.contracts).toBe(5);
  });

  it("scores against doing nothing and against buying one contract and holding", () => {
    const ep = episode([100, 104, 107.5]);
    const s = run(ep, [futures(2), week]);
    // 2 × 7.5 × $1,000 = +$15,000; one contract held made 7.5 × $1,000 = $7,500.
    expect(score(ep, s)).toEqual({
      final: 115_000,
      result: 15_000,
      resultPct: 0.15,
      buyHold: 7_500,
      buyHoldPct: 0.075,
    });
  });

  it.each(EPISODE_IDS)("%s: doing nothing ends at $100,000, and holding one contract matches the index", (id) => {
    const ep = getEpisode(id);
    let nothing = newGame();
    let holder = run(ep, [futures(1)]);
    while (nothing.status === "playing") nothing = run(ep, [week], nothing);
    while (holder.status === "playing") holder = run(ep, [week], holder);
    expect(score(ep, nothing).result).toBe(0);
    expect(holder.status).toBe("finished");
    // Daily settlement rounds to cents each day, so allow a few cents of drift.
    expect(Math.abs(score(ep, holder).result - score(ep, nothing).buyHold)).toBeLessThan(2);
  });
});

describe("review", () => {
  const futures = (contracts: number): Action => ({ kind: "futures", contracts });
  const day: Action = { kind: "advance", days: 1 };
  const week: Action = { kind: "advance", days: 5 };

  it("splits futures into stretches, each with its own gain or loss", () => {
    // Playable days: 100, 104, 110, 107, 101.
    const ep = episode([100, 104, 110, 107, 101]);
    // Long 2 for two days (+10 points), then short 1 for two days (−9 points).
    const { items, equity: path } = review(ep, [futures(2), day, day, futures(-3), day, day]);
    expect(items).toEqual([
      // 2 × $1,000 × (110 − 100) = $20,000
      { kind: "futures", contracts: 2, fromDay: CONTEXT_DAYS, toDay: CONTEXT_DAYS + 2, pnl: 20_000 },
      // −1 × $1,000 × (101 − 110) = $9,000
      { kind: "futures", contracts: -1, fromDay: CONTEXT_DAYS + 2, toDay: CONTEXT_DAYS + 4, pnl: 9_000 },
    ]);
    expect(path).toEqual([100_000, 108_000, 120_000, 123_000, 129_000]);
  });

  it("records what an option cost and what it returned", () => {
    const ep = episode([100, 100, 90, 90, 90, 90]);
    const strike = strikesAt(ep, CONTEXT_DAYS)[2]; // at the money: 100
    const actions: Action[] = [{ kind: "buyOption", type: "put", strike, contracts: 1 }, week];
    const end = run(ep, actions);
    const { items } = review(ep, actions);
    expect(items).toHaveLength(1);
    const item = items[0];
    if (item.kind !== "option") throw new Error("expected an option");
    // The put expires on the last day worth (100 − 90) × $1,000 = $10,000.
    expect(item.returned).toBe(10_000);
    expect(item.how).toBe("expired");
    expect(item.pnl).toBeCloseTo(10_000 - item.paid, 2);
    // The one position explains the whole result.
    expect(item.pnl).toBeCloseTo(score(ep, end).result, 2);
  });

  it.each(EPISODE_IDS)("%s: the breakdown adds up to the result", (id) => {
    const ep = getEpisode(id);
    const actions: Action[] = [
      { kind: "buyOption", type: "put", strike: strikesAt(ep, CONTEXT_DAYS)[1], contracts: 2 },
      futures(1),
      week,
      week,
      futures(-2),
      week,
    ];
    let state = run(ep, actions);
    while (state.status === "playing") {
      actions.push(week);
      state = run(ep, [week], state);
    }
    const { items, equity: path } = review(ep, actions);
    expect(path).toHaveLength(ep.days.length - CONTEXT_DAYS);
    if (state.status === "finished") {
      const total = items.reduce((sum, item) => sum + item.pnl, 0);
      expect(total).toBeCloseTo(score(ep, state).result, 2);
      expect(path.at(-1)).toBe(score(ep, state).final);
    }
  });
});

describe("hedgeScore", () => {
  const day: Action = { kind: "advance", days: 1 };
  const ep = episode([100, 104, 96, 101, 93]);

  it("with no trades, the sale is fully exposed", () => {
    const s = hedgeScore(ep, review(ep, [day, day, day, day]).equity);
    expect(s.locked).toBe(200_000); // 2,000 units × 100
    expect(s.unhedged).toBe(186_000); // 2,000 × 93
    expect(s.trading).toBe(0);
    expect(s.total).toBe(186_000);
    expect(s.cut).toBe(0);
    expect(s.lowHedged).toBe(186_000);
  });

  it("selling futures for the whole sale removes every swing", () => {
    const contracts = -PRODUCER_UNITS / 1_000; // short 2
    const s = hedgeScore(ep, review(ep, [{ kind: "futures", contracts }, day, day, day, day]).equity);
    // The sale fell $14,000; the short futures made $14,000.
    expect(s.trading).toBe(14_000);
    expect(s.total).toBe(200_000);
    expect(s.swingHedged).toBeCloseTo(0, 6);
    expect(s.cut).toBeCloseTo(1, 6);
    expect(s.lowHedged).toBe(200_000);
    expect(s.lowUnhedged).toBe(186_000);
  });

  it("hedging half the sale halves the swings", () => {
    const s = hedgeScore(ep, review(ep, [{ kind: "futures", contracts: -1 }, day, day, day, day]).equity);
    expect(s.cut).toBeCloseTo(0.5, 6);
    expect(s.total).toBe(193_000); // 186,000 + 7,000
  });

  it("buying futures on top of the sale adds risk", () => {
    const s = hedgeScore(ep, review(ep, [{ kind: "futures", contracts: 2 }, day, day, day, day]).equity);
    expect(s.cut).toBeCloseTo(-1, 6);
  });
});
