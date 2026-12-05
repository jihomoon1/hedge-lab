// The historical episodes behind the trading simulator, and the
// "trading index" a visitor actually trades.
//
// WHY an index and not raw prices: it hides which market the episode is, it
// makes every episode the same size to trade, and it removes price jumps that
// come from the data switching contracts rather than from the market moving.

import file from "../data/episodes.json";
import { expiriesBetween } from "./contracts";

/** Trading days shown as context before the visitor can trade. */
export const CONTEXT_DAYS = 30;

export type EpisodeId = "oil-2008" | "oil-2020" | "corn-2008" | "corn-2012" | "wheat-2022" | "gas-2005";
export type Commodity = "oil" | "corn" | "wheat" | "gas";

/** One episode as saved by scripts/fetch-episodes.ts. */
export type RawEpisode = {
  id: EpisodeId;
  commodity: Commodity;
  year: number;
  /** Daily closes of the front-month continuous series, oldest first. */
  closes: { date: string; close: number }[];
  /** 3-month T-bill rate in percent, on the days it was published. */
  rates: { date: string; value: number }[];
};

export type EpisodeDay = {
  date: string;
  /** The real close: $ a barrel (oil), cents a bushel (corn, wheat) or $ per million Btu (natural gas). */
  close: number;
  /** The trading index: exactly 100 on the first playable day. */
  index: number;
  /** True when the series switched contracts this day; the index does not move. */
  roll: boolean;
  /** 3-month T-bill rate as a decimal (0.02 = 2%). */
  rate: number;
};

export type Episode = {
  id: EpisodeId;
  commodity: Commodity;
  year: number;
  days: EpisodeDay[];
  /** Days left out because the close was at or below zero. */
  omitted: { date: string; close: number }[];
};

/**
 * The order sets the blind labels: Episode A, B, C...
 * WHY new episodes go at the end: a shared link stores an episode's position
 * in this list, so reordering it would break links people have already sent.
 */
export const EPISODE_IDS: EpisodeId[] = ["corn-2012", "oil-2008", "corn-2008", "oil-2020", "wheat-2022", "gas-2005"];

/** The blind label of an episode: "A" for the first in EPISODE_IDS, and so on. */
export const episodeLetter = (id: EpisodeId) => String.fromCharCode(65 + EPISODE_IDS.indexOf(id));

/** Corn and wheat futures exist for March, May, July, September and December. */
const GRAIN_MONTHS = [3, 5, 7, 9, 12];

/**
 * The last trading day of each contract that expires during the episode.
 *
 * Oil (CME rule): three business days before the 25th of the month before
 * delivery; see lib/contracts.ts.
 * Corn and wheat (CBOT rule): the business day before the 15th of the
 * contract month.
 * Natural gas (NYMEX rule): the third-to-last business day of every month
 * (the month before delivery).
 * `tradingDays` is the episode's own dates, which is the exchange calendar.
 */
export function lastTradeDates(commodity: Commodity, year: number, tradingDays: string[]): string[] {
  if (commodity === "oil") return expiriesBetween(`${year}-01-01`, `${year}-12-31`);
  const out: string[] = [];
  if (commodity === "gas") {
    for (let month = 1; month <= 12; month++) {
      const prefix = `${year}-${String(month).padStart(2, "0")}`;
      const thirdLast = tradingDays.filter((d) => d.startsWith(prefix)).at(-3);
      if (thirdLast) out.push(thirdLast);
    }
    return out;
  }
  for (const month of GRAIN_MONTHS) {
    const fifteenth = `${year}-${String(month).padStart(2, "0")}-15`;
    const before = tradingDays.filter((d) => d < fifteenth).at(-1);
    if (before && before.slice(0, 7) === fifteenth.slice(0, 7)) out.push(before);
  }
  return out;
}

/**
 * Turn raw closes into the trading index.
 *
 * 1. Leave out any day with a close at or below zero (April 20, 2020).
 * 2. A roll day is the first trading day after a contract's last trading day.
 *    Checked against Yahoo on 2026-11-16: ZC=F differed from ZCZ26.CBT through
 *    2026-09-14 (the September contract's last day) and matched it from
 *    2026-09-15 on, so Yahoo switches the day after expiry. lib/pricing.ts
 *    records the same check for CL=F. Wheat (ZW=F) and natural gas (NG=F)
 *    are assumed to switch the same way; that has not been checked separately.
 * 3. The index follows each day's percentage change, except on roll days,
 *    where it stays put.
 * 4. Scale so the first playable day is exactly 100.
 */
export function buildEpisode(raw: RawEpisode): Episode {
  const kept = raw.closes.filter((c) => c.close > 0);
  const omitted = raw.closes.filter((c) => c.close <= 0);
  if (kept.length <= CONTEXT_DAYS) {
    throw new Error(`Episode ${raw.id} has too few days to play`);
  }

  const dates = kept.map((c) => c.date);
  const rollDays = new Set<string>();
  for (const expiry of lastTradeDates(raw.commodity, raw.year, dates)) {
    const next = dates.find((d) => d > expiry);
    if (next) rollDays.add(next);
  }

  const unscaled: number[] = [1];
  for (let i = 1; i < kept.length; i++) {
    const change = rollDays.has(kept[i].date) ? 1 : kept[i].close / kept[i - 1].close;
    unscaled.push(unscaled[i - 1] * change);
  }
  const scale = 100 / unscaled[CONTEXT_DAYS];

  let rateIndex = -1;
  const days = kept.map((c, i) => {
    // The latest published rate on or before this day.
    while (rateIndex + 1 < raw.rates.length && raw.rates[rateIndex + 1].date <= c.date) rateIndex++;
    if (rateIndex < 0) throw new Error(`Episode ${raw.id} has no interest rate for ${c.date}`);
    return {
      date: c.date,
      close: c.close,
      index: i === CONTEXT_DAYS ? 100 : unscaled[i] * scale,
      roll: rollDays.has(c.date),
      rate: raw.rates[rateIndex].value / 100,
    };
  });

  return { id: raw.id, commodity: raw.commodity, year: raw.year, days, omitted };
}

const built = new Map<EpisodeId, Episode>();

export function getEpisode(id: EpisodeId): Episode {
  let episode = built.get(id);
  if (!episode) {
    const raw = (file.episodes as RawEpisode[]).find((e) => e.id === id);
    if (!raw) throw new Error(`Unknown episode ${id}`);
    episode = buildEpisode(raw);
    built.set(id, episode);
  }
  return episode;
}

export function isEpisodeId(text: string): text is EpisodeId {
  return (EPISODE_IDS as string[]).includes(text);
}
