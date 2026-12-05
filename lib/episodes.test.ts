import { describe, expect, it } from "vitest";
import {
  CONTEXT_DAYS,
  EPISODE_IDS,
  buildEpisode,
  getEpisode,
  lastTradeDates,
  type RawEpisode,
} from "./episodes";

/** Weekdays from `from`, one per close. */
function weekdays(from: string, count: number): string[] {
  const out: string[] = [];
  let t = Date.parse(`${from}T00:00:00Z`);
  while (out.length < count) {
    const d = new Date(t);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) out.push(d.toISOString().slice(0, 10));
    t += 86_400_000;
  }
  return out;
}

/** A corn episode starting in mid-September 2011-style dates that avoid every expiry. */
function raw(closes: number[], from = "2012-09-17"): RawEpisode {
  const dates = weekdays(from, closes.length);
  return {
    id: "corn-2012",
    commodity: "corn",
    year: 2012,
    closes: closes.map((close, i) => ({ date: dates[i], close })),
    rates: [{ date: "2012-01-03", value: 2 }],
  };
}

const flat = (n: number, value = 50) => Array.from({ length: n }, () => value);

describe("buildEpisode", () => {
  it("is exactly 100 on the first playable day", () => {
    const episode = buildEpisode(raw([...flat(CONTEXT_DAYS, 40), 50, 55]));
    expect(episode.days[CONTEXT_DAYS].index).toBe(100);
    // Earlier days keep their real proportion: 40 ÷ 50 × 100 = 80.
    expect(episode.days[0].index).toBeCloseTo(80, 10);
  });

  it("follows each day's percentage change", () => {
    const episode = buildEpisode(raw([...flat(CONTEXT_DAYS), 50, 55, 44]));
    // 55 ÷ 50 = +10%, then 44 ÷ 55 = −20%.
    expect(episode.days[CONTEXT_DAYS + 1].index).toBeCloseTo(110, 10);
    expect(episode.days[CONTEXT_DAYS + 2].index).toBeCloseTo(88, 10);
  });

  it("does not move the index on a contract-switch day", () => {
    // From Monday, November 5, 2012, day 30 (index 29) is Friday, December 14,
    // the business day before the 15th: the December contract's last day.
    // So the first playable day, Monday, December 17, is a switch day.
    const closes = [...flat(CONTEXT_DAYS), 60, 66];
    const episode = buildEpisode(raw(closes, "2012-11-05"));
    expect(episode.days[CONTEXT_DAYS - 1].date).toBe("2012-12-14");
    expect(episode.days[CONTEXT_DAYS].roll).toBe(true);
    // 50 → 60 is the switch, not a move: the index was already 100 the day before.
    expect(episode.days[CONTEXT_DAYS - 1].index).toBeCloseTo(100, 10);
    // The next day's real move still counts: 66 ÷ 60 = +10%.
    expect(episode.days[CONTEXT_DAYS + 1].index).toBeCloseTo(110, 10);
    expect(episode.days[CONTEXT_DAYS + 1].roll).toBe(false);
  });

  it("leaves out a close at or below zero and bridges the gap", () => {
    const episode = buildEpisode(raw([...flat(CONTEXT_DAYS), 50, -37.63, 25]));
    expect(episode.omitted).toEqual([{ date: expect.any(String), close: -37.63 }]);
    expect(episode.days).toHaveLength(CONTEXT_DAYS + 2);
    // 25 ÷ 50 = −50%, measured from the last day that was kept.
    expect(episode.days[CONTEXT_DAYS + 1].index).toBeCloseTo(50, 10);
  });

  it("uses the latest interest rate on or before each day", () => {
    const input = raw([...flat(CONTEXT_DAYS), 50, 50]);
    input.rates = [
      { date: "2012-01-03", value: 2 },
      { date: input.closes[5].date, value: 3 },
    ];
    const episode = buildEpisode(input);
    expect(episode.days[4].rate).toBe(0.02);
    expect(episode.days[5].rate).toBe(0.03);
    expect(episode.days[6].rate).toBe(0.03); // no new rate: yesterday's carries
  });

  it("refuses an episode too short to play", () => {
    expect(() => buildEpisode(raw(flat(CONTEXT_DAYS)))).toThrow();
  });
});

describe("lastTradeDates", () => {
  it("gives corn's five contracts, each the business day before the 15th", () => {
    const days = getEpisode("corn-2012").days.map((d) => d.date);
    expect(lastTradeDates("corn", 2012, days)).toEqual([
      "2012-03-14",
      "2012-05-14",
      "2012-07-13", // the 15th was a Sunday
      "2012-09-14", // the 15th was a Saturday
      "2012-12-14", // the 15th was a Saturday
    ]);
  });

  it("gives natural gas twelve expiries, each the third-to-last trading day of its month", () => {
    const days = getEpisode("gas-2005").days.map((d) => d.date);
    const expiries = lastTradeDates("gas", 2005, days);
    expect(expiries).toHaveLength(12);
    // January 2005 ended Thu 27, Fri 28, Mon 31: the third-to-last trading day is the 27th.
    expect(expiries[0]).toBe("2005-01-27");
  });

  it("gives oil twelve expiries a year, including the two famous ones", () => {
    expect(lastTradeDates("oil", 2008, [])).toHaveLength(12);
    expect(lastTradeDates("oil", 2008, [])).toContain("2008-09-22");
    expect(lastTradeDates("oil", 2020, [])).toContain("2020-04-21");
  });
});

describe("the saved episodes", () => {
  it.each(EPISODE_IDS)("%s builds, starts at 100, and has only positive prices", (id) => {
    const episode = getEpisode(id);
    expect(episode.days.length).toBeGreaterThan(240);
    expect(episode.days[CONTEXT_DAYS].index).toBe(100);
    expect(episode.days.every((d) => d.close > 0 && d.index > 0)).toBe(true);
    // T-bill rates dipped slightly below zero in March 2020; that is real data.
    expect(episode.days.every((d) => d.rate > -0.01 && d.rate < 0.1)).toBe(true);
  });

  it("leaves out only April 20, 2020", () => {
    expect(getEpisode("oil-2020").omitted).toEqual([{ date: "2020-04-20", close: -37.63 }]);
    expect(getEpisode("oil-2008").omitted).toEqual([]);
    expect(getEpisode("corn-2008").omitted).toEqual([]);
    expect(getEpisode("corn-2012").omitted).toEqual([]);
    expect(getEpisode("wheat-2022").omitted).toEqual([]);
    expect(getEpisode("gas-2005").omitted).toEqual([]);
  });

  it("switches oil contracts the day after expiry", () => {
    const days = getEpisode("oil-2020").days;
    expect(days.find((d) => d.date === "2020-04-22")!.roll).toBe(true);
    expect(days.find((d) => d.date === "2020-04-21")!.roll).toBe(false);
  });
});
