// One-off: fetch the raw history behind the trading-simulator episodes and
// save it to data/episodes.json. History does not change, so an episode that
// is already in the file is kept as it is; only missing ones are fetched.
// (Delete the file first to re-fetch and re-check everything.)
//
//   node --env-file=.env.local scripts/fetch-episodes.ts
//
// Nothing is filled in or estimated: a day with no close is left out.

import { existsSync, readFileSync, writeFileSync } from "node:fs";

const EPISODES = [
  { id: "oil-2008", commodity: "oil", year: 2008, symbol: "CL=F" },
  { id: "oil-2020", commodity: "oil", year: 2020, symbol: "CL=F" },
  { id: "corn-2008", commodity: "corn", year: 2008, symbol: "ZC=F" },
  { id: "corn-2012", commodity: "corn", year: 2012, symbol: "ZC=F" },
  { id: "wheat-2022", commodity: "wheat", year: 2022, symbol: "ZW=F" },
  { id: "gas-2005", commodity: "gas", year: 2005, symbol: "NG=F" },
] as const;

const seconds = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 1000);

async function closes(symbol: string, year: number) {
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`);
  url.searchParams.set("period1", String(seconds(`${year}-01-01`)));
  url.searchParams.set("period2", String(seconds(`${year + 1}-01-01`)));
  url.searchParams.set("interval", "1d");
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`Yahoo ${symbol} ${year}: HTTP ${res.status}`);
  const result = (await res.json()).chart.result[0];
  const stamps: number[] = result.timestamp;
  const values: (number | null)[] = result.indicators.quote[0].close;
  const out: { date: string; close: number }[] = [];
  stamps.forEach((stamp, i) => {
    const close = values[i];
    if (close === null || !Number.isFinite(close)) return; // no close: leave the day out
    // Daily bars are stamped at midnight New York time, which is 04:00 or 05:00 UTC, so the UTC date is the trading date.
    const date = new Date(stamp * 1000).toISOString().slice(0, 10);
    if (date.startsWith(String(year))) out.push({ date, close: Math.round(close * 1e4) / 1e4 });
  });
  return out;
}

async function rates(year: number) {
  const key = process.env.FRED_API_KEY;
  if (!key) throw new Error("FRED_API_KEY is not set");
  const url = new URL("https://api.stlouisfed.org/fred/series/observations");
  url.searchParams.set("series_id", "DTB3");
  url.searchParams.set("api_key", key);
  url.searchParams.set("file_type", "json");
  // From December 1 of the year before, so the first trading day has a rate.
  url.searchParams.set("observation_start", `${year - 1}-12-01`);
  url.searchParams.set("observation_end", `${year}-12-31`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`FRED DTB3 ${year}: HTTP ${res.status}`);
  const body: { observations: { date: string; value: string }[] } = await res.json();
  return body.observations
    .filter((o) => o.value !== "." && Number.isFinite(Number(o.value)))
    .map((o) => ({ date: o.date, value: Number(o.value) }));
}

const file = new URL("../data/episodes.json", import.meta.url);
const saved: { id: string }[] = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).episodes : [];

const episodes = [];
for (const episode of EPISODES) {
  const kept = saved.find((e) => e.id === episode.id);
  if (kept) {
    console.log(`${episode.id}: already saved, kept`);
    episodes.push(kept);
    continue;
  }
  const [c, r] = await Promise.all([closes(episode.symbol, episode.year), rates(episode.year)]);
  console.log(`${episode.id}: ${c.length} closes (${c[0].date} to ${c.at(-1)!.date}), ${r.length} rates`);
  episodes.push({ ...episode, closes: c, rates: r });
}

writeFileSync(
  file,
  JSON.stringify({ fetchedAt: new Date().toISOString(), episodes }) + "\n",
);
