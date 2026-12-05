// The trading simulator's rules engine.
//
// Everything here is a pure function: the same episode and the same list of
// actions always give the same account, and nothing reads the screen or the
// network. The page, the saved game and the share link all work by replaying a
// list of actions through `replay`.

import type { Episode } from "./episodes";
import { CONTEXT_DAYS } from "./episodes";
import { black76Call, black76Put, realizedVol, type OptionType } from "./pricing";

/** Pretend money each game starts with, in $. */
export const START_CASH = 100_000;
/** One contract gains or loses this many $ for each 1-point move in the index. */
export const MULTIPLIER = 1_000;
/** Share of a futures position's value set aside as a deposit. */
export const MARGIN_RATE = 0.1;
/** Trading days in "Next week". */
export const WEEK = 5;
/** An option lasts this many trading days, about three months. */
export const OPTION_LIFE_DAYS = 63;
/** Strikes on offer, as a share of the current index. */
export const STRIKE_STEPS = [0.9, 0.95, 1, 1.05, 1.1];
/** The most contracts one trade can ask for; keeps typos and bad links sane. */
export const MAX_CONTRACTS = 1_000;

export type OptionPosition = {
  id: number;
  type: OptionType;
  strike: number;
  contracts: number;
  /** Index into episode.days of the day it expires. */
  expiryDay: number;
  /** Total $ paid for it. */
  paid: number;
};

export type Action =
  /** Buy (positive) or sell (negative) this many futures contracts. */
  | { kind: "futures"; contracts: number }
  | { kind: "buyOption"; type: OptionType; strike: number; contracts: number }
  /** Sell a whole option position back at today's price. */
  | { kind: "sellOption"; id: number }
  | { kind: "advance"; days: 1 | 5 };

export type Refusal =
  | "notPlaying"
  | "badQuantity"
  | "noCash"
  | "noVol"
  | "badStrike"
  | "noSuchOption";

export type Trade = {
  /** Index into episode.days of the day the trade was made. */
  day: number;
  action: Exclude<Action, { kind: "advance" }>;
  /** $ in (positive) or out (negative) of cash because of this trade. */
  cash: number;
};

export type SimState = {
  /** Index into episode.days of today. */
  day: number;
  /** $ in the account. Futures gains and losses are added to it every day. */
  cash: number;
  /** Net futures position: positive is long, negative is short. `entry` is the average price, for display. */
  futures: { contracts: number; entry: number };
  options: OptionPosition[];
  nextOptionId: number;
  /** Every accepted action, in order. Replaying it rebuilds this state. */
  actions: Action[];
  trades: Trade[];
  status: "playing" | "finished" | "blown";
};

export type Result = { state: SimState; refused?: Refusal };

/** Round to whole cents, so every amount on screen adds up. */
const cents = (x: number) => Math.round(x * 100) / 100;

const lastDay = (ep: Episode) => ep.days.length - 1;

const isCount = (n: number) => Number.isInteger(n) && n > 0 && n <= MAX_CONTRACTS;

export function newGame(): SimState {
  return {
    day: CONTEXT_DAYS,
    cash: START_CASH,
    futures: { contracts: 0, entry: 0 },
    options: [],
    nextOptionId: 1,
    actions: [],
    trades: [],
    status: "playing",
  };
}

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

/** 30-day realized vol of the index up to and including `day`, or null if there is none. */
export function volAt(ep: Episode, day: number): number | null {
  const points = ep.days.slice(0, day + 1).map((d) => ({ close: d.index, roll: d.roll }));
  return realizedVol(points);
}

/** The strikes on offer on `day`: 90% to 110% of the index, as whole numbers. */
export function strikesAt(ep: Episode, day: number): number[] {
  const index = ep.days[day].index;
  const strikes = STRIKE_STEPS.map((step) => Math.round(index * step)).filter((k) => k > 0);
  return [...new Set(strikes)];
}

/** The day an option bought on `day` expires: about three months on, or the episode's end. */
export function expiryFor(ep: Episode, day: number): number {
  return Math.min(day + OPTION_LIFE_DAYS, lastDay(ep));
}

/**
 * What one unit of an option is worth on `day`, by Black-76.
 *   F = the index, vol = 30-day realized vol, T = trading days left ÷ 252,
 *   r = that day's 3-month T-bill rate.
 * On its expiry day it is worth exactly its payoff.
 */
export function optionValue(
  ep: Episode,
  day: number,
  option: Pick<OptionPosition, "type" | "strike" | "expiryDay">,
): number {
  const F = ep.days[day].index;
  const daysLeft = option.expiryDay - day;
  if (daysLeft <= 0) {
    return option.type === "call" ? Math.max(F - option.strike, 0) : Math.max(option.strike - F, 0);
  }
  const vol = volAt(ep, day) ?? 0; // no vol: Black-76 falls back to the discounted payoff
  const price = option.type === "call" ? black76Call : black76Put;
  return price(F, option.strike, vol, daysLeft / 252, ep.days[day].rate);
}

/** What a whole option position is worth today, in $. */
export function positionValue(ep: Episode, day: number, option: OptionPosition): number {
  return cents(optionValue(ep, day, option) * option.contracts * MULTIPLIER);
}

// ---------------------------------------------------------------------------
// The account
// ---------------------------------------------------------------------------

/** The deposit set aside for open futures: 10% of the position's value today. */
export function margin(ep: Episode, s: SimState): number {
  return cents(Math.abs(s.futures.contracts) * ep.days[s.day].index * MULTIPLIER * MARGIN_RATE);
}

/** Cash that is not set aside as a deposit. */
export function freeCash(ep: Episode, s: SimState): number {
  return cents(s.cash - margin(ep, s));
}

/** Total value of all open options, in $. */
export function optionsValue(ep: Episode, s: SimState): number {
  return cents(s.options.reduce((sum, o) => sum + positionValue(ep, s.day, o), 0));
}

/**
 * Account value: cash plus what the options could be sold for. Futures gains
 * and losses are already in cash, because they are settled every day.
 */
export function equity(ep: Episode, s: SimState): number {
  return cents(s.cash + optionsValue(ep, s));
}

/** Gain or loss on the open futures position since it was entered, in $. For display. */
export function futuresPnl(ep: Episode, s: SimState): number {
  const { contracts, entry } = s.futures;
  return cents(cents(contracts * ep.days[s.day].index * MULTIPLIER) - cents(contracts * entry * MULTIPLIER));
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function tradeFutures(ep: Episode, s: SimState, delta: number): Result {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > MAX_CONTRACTS) {
    return { state: s, refused: "badQuantity" };
  }
  const index = ep.days[s.day].index;
  const before = s.futures.contracts;
  const after = before + delta;

  // Only a bigger position needs a bigger deposit; cutting one back is always allowed.
  if (Math.abs(after) > Math.abs(before)) {
    const needed = cents(Math.abs(after) * index * MULTIPLIER * MARGIN_RATE);
    if (needed > s.cash) return { state: s, refused: "noCash" };
  }

  let entry = s.futures.entry;
  if (after === 0) entry = 0;
  else if (before === 0 || Math.sign(after) !== Math.sign(before)) entry = index; // new or flipped
  else if (Math.abs(after) > Math.abs(before)) {
    entry = (before * s.futures.entry + delta * index) / after; // added: average the price
  }

  const action: Action = { kind: "futures", contracts: delta };
  return {
    state: {
      ...s,
      futures: { contracts: after, entry },
      actions: [...s.actions, action],
      trades: [...s.trades, { day: s.day, action, cash: 0 }],
    },
  };
}

function buyOption(ep: Episode, s: SimState, type: OptionType, strike: number, contracts: number): Result {
  if (!isCount(contracts)) return { state: s, refused: "badQuantity" };
  if (!strikesAt(ep, s.day).includes(strike)) return { state: s, refused: "badStrike" };
  const vol = volAt(ep, s.day);
  if (vol === null || !(vol > 0)) return { state: s, refused: "noVol" };

  const expiryDay = expiryFor(ep, s.day);
  const cost = cents(optionValue(ep, s.day, { type, strike, expiryDay }) * contracts * MULTIPLIER);
  if (cost > freeCash(ep, s)) return { state: s, refused: "noCash" };

  const action: Action = { kind: "buyOption", type, strike, contracts };
  return {
    state: {
      ...s,
      cash: cents(s.cash - cost),
      options: [...s.options, { id: s.nextOptionId, type, strike, contracts, expiryDay, paid: cost }],
      nextOptionId: s.nextOptionId + 1,
      actions: [...s.actions, action],
      trades: [...s.trades, { day: s.day, action, cash: -cost }],
    },
  };
}

function sellOption(ep: Episode, s: SimState, id: number): Result {
  const option = s.options.find((o) => o.id === id);
  if (!option) return { state: s, refused: "noSuchOption" };
  const proceeds = positionValue(ep, s.day, option);
  const action: Action = { kind: "sellOption", id };
  return {
    state: {
      ...s,
      cash: cents(s.cash + proceeds),
      options: s.options.filter((o) => o.id !== id),
      actions: [...s.actions, action],
      trades: [...s.trades, { day: s.day, action, cash: proceeds }],
    },
  };
}

/** Move one trading day forward: settle futures, pay out expiring options, check the account. */
function nextDay(ep: Episode, s: SimState): SimState {
  const day = s.day + 1;
  // Today's gain or loss is the change in the position's value, with each
  // day's value rounded to cents first. That way the daily amounts add up
  // exactly to the gain or loss shown on the position.
  const worth = (d: number) => cents(s.futures.contracts * ep.days[d].index * MULTIPLIER);
  let cash = cents(s.cash + worth(day) - worth(s.day));

  const open: OptionPosition[] = [];
  for (const option of s.options) {
    if (option.expiryDay <= day) cash = cents(cash + positionValue(ep, day, option));
    else open.push(option);
  }

  let next: SimState = { ...s, day, cash, options: open };
  if (equity(ep, next) <= 0) {
    // Blown up: everything is closed and nothing is left.
    return { ...next, cash: 0, futures: { contracts: 0, entry: 0 }, options: [], status: "blown" };
  }
  if (day === lastDay(ep)) {
    // The episode is over. Futures are closed at the final price, which today's
    // settlement has already paid; options expiring today were paid above.
    next = { ...next, futures: { contracts: 0, entry: 0 }, status: "finished" };
  }
  return next;
}

function advance(ep: Episode, s: SimState, days: number): Result {
  if (days !== 1 && days !== WEEK) return { state: s, refused: "badQuantity" };
  let next = s;
  for (let i = 0; i < days && next.status === "playing"; i++) next = nextDay(ep, next);
  return { state: { ...next, actions: [...s.actions, { kind: "advance", days }] } };
}

/** Apply one action. A refused action returns the same state and the reason. */
export function apply(ep: Episode, s: SimState, action: Action): Result {
  if (s.status !== "playing") return { state: s, refused: "notPlaying" };
  switch (action.kind) {
    case "futures":
      return tradeFutures(ep, s, action.contracts);
    case "buyOption":
      return buyOption(ep, s, action.type, action.strike, action.contracts);
    case "sellOption":
      return sellOption(ep, s, action.id);
    case "advance":
      return advance(ep, s, action.days);
  }
}

/** Rebuild a game from its actions. Stops at the first refused action. */
export function replay(ep: Episode, actions: Action[]): Result {
  let state = newGame();
  for (const action of actions) {
    const result = apply(ep, state, action);
    if (result.refused) return result;
    state = result.state;
  }
  return { state };
}

// ---------------------------------------------------------------------------
// Score
// ---------------------------------------------------------------------------

export type Score = {
  /** Final account value, in $. */
  final: number;
  /** final − START_CASH. */
  result: number;
  /** result as a share of START_CASH (0.1 = +10%). */
  resultPct: number;
  /** What one futures contract bought on the first playable day and held to the end made or lost, in $. */
  buyHold: number;
  buyHoldPct: number;
};

export function score(ep: Episode, s: SimState): Score {
  const final = equity(ep, s);
  const result = cents(final - START_CASH);
  // The index is 100 on the first playable day.
  const buyHold = cents((ep.days[lastDay(ep)].index - 100) * MULTIPLIER);
  return {
    final,
    result,
    resultPct: result / START_CASH,
    buyHold,
    buyHoldPct: buyHold / START_CASH,
  };
}

// ---------------------------------------------------------------------------
// Review: where a finished game's result came from
// ---------------------------------------------------------------------------

/** A run of days over which the same futures position was held. */
export type Stretch = {
  kind: "futures";
  /** Positive is long (bought), negative is short (sold). */
  contracts: number;
  /** Indexes into episode.days. */
  fromDay: number;
  toDay: number;
  /** Gain or loss over the stretch, in $: the sum of its daily settlements. */
  pnl: number;
};

/** What became of one option position. */
export type OptionOutcome = {
  kind: "option";
  type: OptionType;
  strike: number;
  contracts: number;
  boughtDay: number;
  endDay: number;
  paid: number;
  /** $ received when it was sold back or expired; 0 if the account blew up first. */
  returned: number;
  how: "sold" | "expired" | "lost";
  /** returned − paid. */
  pnl: number;
};

export type ReviewItem = Stretch | OptionOutcome;

export type Review = {
  /** Account value at the close of every day from the first playable day to the episode's last. */
  equity: number[];
  /** In the order they began. Unless the account blew up, their gains and losses add up to the result. */
  items: ReviewItem[];
};

/**
 * Replay a game one day at a time and record what each position made or lost.
 * Stops quietly at an action the rules refuse, like `replay`.
 */
export function review(ep: Episode, actions: Action[]): Review {
  let state = newGame();
  const path = [equity(ep, state)];
  const items: ReviewItem[] = [];
  const bought = new Map<number, number>(); // option id → day bought
  let stretch: Stretch | null = null;

  const close = (o: OptionPosition, endDay: number, returned: number, how: OptionOutcome["how"]) => {
    items.push({
      kind: "option",
      type: o.type,
      strike: o.strike,
      contracts: o.contracts,
      boughtDay: bought.get(o.id) ?? endDay,
      endDay,
      paid: o.paid,
      returned,
      how,
      pnl: cents(returned - o.paid),
    });
  };

  outer: for (const action of actions) {
    if (action.kind !== "advance") {
      const before = state;
      const result = apply(ep, state, action);
      if (result.refused) break;
      state = result.state;
      if (action.kind === "buyOption") bought.set(before.nextOptionId, before.day);
      if (action.kind === "sellOption") {
        const option = before.options.find((o) => o.id === action.id)!;
        close(option, before.day, cents(state.cash - before.cash), "sold");
      }
      continue;
    }
    for (let i = 0; i < action.days; i++) {
      if (state.status !== "playing") break outer;
      const before = state;
      state = apply(ep, state, { kind: "advance", days: 1 }).state;

      const held = before.futures.contracts;
      if (held !== 0) {
        const index = (d: number) => ep.days[d].index;
        const pnl = cents(cents(held * index(state.day) * MULTIPLIER) - cents(held * index(before.day) * MULTIPLIER));
        if (stretch && stretch.contracts === held && stretch.toDay === before.day) {
          stretch.toDay = state.day;
          stretch.pnl = cents(stretch.pnl + pnl);
        } else {
          stretch = { kind: "futures", contracts: held, fromDay: before.day, toDay: state.day, pnl };
          items.push(stretch);
        }
      }
      for (const option of before.options) {
        if (state.options.some((o) => o.id === option.id)) continue;
        if (state.status === "blown") close(option, state.day, 0, "lost");
        else close(option, state.day, positionValue(ep, state.day, option), "expired");
      }
      path.push(equity(ep, state));
    }
  }
  // A blown account stays at zero for the rest of the episode.
  if (state.status === "blown") {
    while (path.length < ep.days.length - CONTEXT_DAYS) path.push(0);
  }
  return { equity: path, items };
}

// ---------------------------------------------------------------------------
// The producer's goal: protect a sale, not make a trading profit
// ---------------------------------------------------------------------------

export type Role = "trader" | "producer";

/**
 * In the producer's game you will sell this many units on the last day.
 * It equals two futures contracts, so selling two contracts hedges all of it.
 */
export const PRODUCER_UNITS = 2 * MULTIPLIER;

export type HedgeScore = {
  /** What the sale was worth on the first day, in $: the amount a perfect lock would have kept. */
  locked: number;
  /** What the sale fetched at the final price, in $. */
  unhedged: number;
  /** Gain or loss on the trades, in $. */
  trading: number;
  /** unhedged + trading. */
  total: number;
  /** Typical daily move (standard deviation of daily changes) of the sale's value alone, in $. */
  swingUnhedged: number;
  /** The same for the sale plus the trading account. */
  swingHedged: number;
  /** Share of the swings the trades removed: 1 − swingHedged ÷ swingUnhedged. Negative if they added risk. */
  cut: number;
  /** The lowest the sale alone was worth on any day, in $. */
  lowUnhedged: number;
  /** The lowest the sale plus trading gains was worth on any day, in $. */
  lowHedged: number;
};

/** Standard deviation of the day-to-day changes in a series (sample, n − 1). */
function swing(series: number[]): number {
  const changes = series.slice(1).map((value, i) => value - series[i]);
  if (changes.length < 2) return 0;
  const mean = changes.reduce((a, b) => a + b, 0) / changes.length;
  const variance = changes.reduce((a, b) => a + (b - mean) ** 2, 0) / (changes.length - 1);
  return Math.sqrt(variance);
}

/** Score a producer's game from the daily account values that `review` returns. */
export function hedgeScore(ep: Episode, equityPath: number[]): HedgeScore {
  const sale = equityPath.map((_, i) => PRODUCER_UNITS * ep.days[CONTEXT_DAYS + i].index);
  const both = equityPath.map((value, i) => sale[i] + value - START_CASH);
  const unhedged = cents(sale[sale.length - 1]);
  const trading = cents(equityPath[equityPath.length - 1] - START_CASH);
  const swingUnhedged = swing(sale);
  const swingHedged = swing(both);
  return {
    locked: cents(sale[0]),
    unhedged,
    trading,
    total: cents(unhedged + trading),
    swingUnhedged,
    swingHedged,
    cut: swingUnhedged > 0 ? 1 - swingHedged / swingUnhedged : 0,
    lowUnhedged: cents(Math.min(...sale)),
    lowHedged: cents(Math.min(...both)),
  };
}
