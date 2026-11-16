# Trading Simulator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `/trade` page where a visitor trades futures and bought options through one of four blind historical episodes (oil 2008, oil 2020, corn 2008, corn 2012) and gets a reveal and a score.

**Architecture:** A committed static file holds raw closes. `lib/episodes.ts` turns them into a trading index. `lib/sim.ts` is a pure rules engine driven by a list of actions; the page, browser save and share link all work by replaying that list.

**Tech Stack:** Next.js 16 App Router, TypeScript, React 19, Tailwind 4, Recharts, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-16-trade-simulator-design.md`

## Global Constraints

- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next-specific code (AGENTS.md).
- All visitor-facing text lives in `lib/copy.ts`, in Plain and Desk modes.
- Never estimate or fill in a missing price. A day with no close is left out.
- Money: USD, two decimals, negatives in parentheses (`lib/format.ts`).
- Round totals to cents first; take differences from rounded totals.
- The lesson page (`app/page.tsx` and its chapters) must not change behavior.
- Episode write-ups are not published until Jiho approves the wording.
- Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

## Review Focus

1. A share link with tampered or impossible actions (trade beyond the deposit, sell an option twice): replay must refuse, and the page shows the "link doesn't work" message. Test in Task 5.
2. Advancing past the last day, or acting after finished or blown up: state unchanged, reason returned. Test in Task 3.
3. An option bought within 63 days of the end: expiry is capped at the last day and settles there. Test in Task 4.
4. Browser storage unavailable or holding a corrupt save: the page starts a new game without an error. Check in Task 6.
5. Reducing or flipping a futures position when cash is short: reducing is always allowed; only the new exposure needs a deposit. Test in Task 3.

---

### Task 1: Episode data

**Files:**
- Create: `scripts/fetch-episodes.ts`, `data/episodes.json`

**Produces:** `data/episodes.json`:

```ts
type EpisodeFile = {
  fetchedAt: string;
  episodes: {
    id: "oil-2008" | "oil-2020" | "corn-2008" | "corn-2012";
    commodity: "oil" | "corn";
    year: number;
    symbol: "CL=F" | "ZC=F";
    closes: { date: string; close: number }[];   // every day Yahoo has a close for, Jan 1 – Dec 31
    rates: { date: string; value: number }[];    // FRED DTB3, percent, days with a value only
  }[];
};
```

- [ ] Write the script: Yahoo chart API (`period1`/`period2`, `interval=1d`) for closes; FRED `DTB3` using `FRED_API_KEY` from `.env.local`, from December 1 of the prior year so the first trading day has a rate. Drop null closes. Generic User-Agent, no personal details.
- [ ] Run it (`npx tsx scripts/fetch-episodes.ts`, or `node --experimental-strip-types`). Expected: four episodes, each 240–255 closes.
- [ ] Commit.

### Task 2: Trading index

**Files:**
- Create: `lib/episodes.ts`, `lib/episodes.test.ts`

**Produces:**

```ts
export const CONTEXT_DAYS = 30;
export type EpisodeId = "oil-2008" | "oil-2020" | "corn-2008" | "corn-2012";
export type EpisodeDay = { date: string; close: number; index: number; roll: boolean; rate: number }; // rate as a decimal
export type Episode = {
  id: EpisodeId; commodity: "oil" | "corn"; year: number;
  days: EpisodeDay[];                       // days[CONTEXT_DAYS].index === 100
  omitted: { date: string; close: number }[];
};
export const EPISODE_IDS: EpisodeId[];      // order sets the labels A–D
export function lastTradeDates(commodity: "oil" | "corn", year: number, tradingDays: string[]): string[];
export function buildEpisode(raw: RawEpisode): Episode;
export function getEpisode(id: EpisodeId): Episode;
```

Rules:
- Oil last trade day: three business days before the 25th of the month before the contract month; if the 25th is not a business day, three business days before the last business day preceding it.
- Corn contract months: March, May, July, September, December. Last trade day: the business day before the 15th of the contract month.
- "Business day" = a date present in the episode's closes.
- A roll day is the first trading day after a last trade day. Its return is zero.
- Any close ≤ 0 is moved to `omitted` (this removes April 20, 2020).
- `rate` = the latest DTB3 value on or before the date, ÷ 100.

- [ ] Tests (synthetic raw episodes): index is 100 at `CONTEXT_DAYS`; index follows percentage changes (closes 50, 55 → index ratio 1.1); a roll day carries the previous index forward; a non-positive close lands in `omitted` and the return bridges the gap; rate falls back to the prior day; `lastTradeDates("corn", 2012, …)` includes the business day before July 15; `lastTradeDates("oil", 2008, …)` gives 12 dates.
- [ ] Implement. Run tests.
- [ ] Verification script (not committed): for each real episode print start, high, low, end closes with dates, the roll days with raw returns, and the ten largest absolute raw returns. Roll days should explain the outsized jumps near expiries. **If they do not line up, stop and report to Jiho.**
- [ ] Commit.

### Task 3: Rules engine, futures and time

**Files:**
- Create: `lib/sim.ts`, `lib/sim.test.ts`

**Produces:**

```ts
export const START_CASH = 100_000, MULTIPLIER = 1_000, MARGIN_RATE = 0.1, WEEK = 5;
export type OptionPosition = { id: number; type: OptionType; strike: number; contracts: number; expiryDay: number; paid: number };
export type Action =
  | { kind: "futures"; contracts: number }                 // signed change in position
  | { kind: "buyOption"; type: OptionType; strike: number; contracts: number }
  | { kind: "sellOption"; id: number }
  | { kind: "advance"; days: 1 | 5 };
export type Refusal = "notPlaying" | "badQuantity" | "noCash" | "noVol" | "badStrike" | "noSuchOption";
export type SimState = {
  day: number; cash: number;
  futures: { contracts: number; entry: number };           // entry = average price, for display
  options: OptionPosition[]; nextOptionId: number;
  actions: Action[];                                       // accepted actions only
  trades: { day: number; action: Action }[];               // non-advance actions, for the reveal
  status: "playing" | "finished" | "blown";
};
export function newGame(ep: Episode): SimState;            // day = CONTEXT_DAYS
export function margin(ep: Episode, s: SimState): number;  // |contracts| × index × MULTIPLIER × MARGIN_RATE
export function equity(ep: Episode, s: SimState): number;  // cash + option values
export function apply(ep: Episode, s: SimState, a: Action): { state: SimState; refused?: Refusal };
export function replay(ep: Episode, actions: Action[]): { state: SimState; refused?: Refusal };
export function score(ep: Episode, s: SimState): { final: number; result: number; resultPct: number; buyHold: number };
```

Rules:
- Futures settle daily: each day advanced, `cash += contracts × (index today − index yesterday) × MULTIPLIER`.
- A futures trade is refused with `noCash` if it increases `|position|` and the new margin exceeds cash. Trades that only reduce `|position|` are always accepted. Contracts are non-zero integers.
- After each day: if `equity ≤ 0`, status `blown`, cash 0, positions cleared, stop.
- On the last day: futures closed, status `finished`. `advance` of 5 stops at the last day.
- Any action when status is not `playing` → `notPlaying`, state unchanged.
- `score`: `final` rounded to cents; `result = final − START_CASH`; `buyHold = round((last index − 100) × MULTIPLIER)` in cents.

- [ ] Tests with a hand-built episode: long 2 at 100 → margin $20,000; index 97 → cash $94,000; short profits when the index falls; a third contract refused when margin would exceed cash; reducing allowed with zero free cash; flipping long 1 to short 1 allowed when the new margin fits; blown up when the loss reaches $100,000; `advance 5` equals five `advance 1`; advance stops at the last day and sets `finished`; actions after finish refused; `score` values; `replay(actions)` reproduces the state.
- [ ] Implement. Run tests. Commit.

### Task 4: Options

**Files:**
- Modify: `lib/sim.ts`, `lib/sim.test.ts`

**Produces:**

```ts
export const OPTION_LIFE_DAYS = 63, STRIKE_STEPS = [0.9, 0.95, 1, 1.05, 1.1];
export function volAt(ep: Episode, day: number): number | null;        // realizedVol over the index up to `day`
export function strikesAt(ep: Episode, day: number): number[];         // rounded to whole numbers, de-duplicated
export function optionValue(ep: Episode, day: number, o: Pick<OptionPosition, "type" | "strike" | "expiryDay">): number; // per unit
```

Rules:
- Price = `black76Call`/`black76Put(F = index, K, vol, T = (expiryDay − day) / 252, r = rate)`; at `T = 0`, intrinsic value.
- `buyOption`: strike must be in `strikesAt` (`badStrike`); vol must exist and be > 0 (`noVol`); cost = price × contracts × MULTIPLIER must be ≤ cash − margin (`noCash`). `expiryDay = min(day + 63, last day)`.
- `sellOption`: cash += value × contracts × MULTIPLIER; unknown id → `noSuchOption`.
- On reaching `expiryDay` during advance: pay intrinsic, remove the position.
- A futures trade's free cash is `cash − margin`; option value does not count toward the deposit.

- [ ] Tests: price matches `black76Call` for known inputs; five strikes at index 100 are 90, 95, 100, 105, 110; call struck 100 expiring at 112 pays $12,000 per contract; a put expiring out of the money pays 0 and is removed; expiry capped at the last day; buying beyond free cash refused; sell-back adds the model value; selling the same id twice refused; a bought put limits the loss of a long future (equity floor check).
- [ ] Implement. Run tests. Commit.

### Task 5: Share links

**Files:**
- Create: `lib/simShare.ts`, `lib/simShare.test.ts`

**Produces:**

```ts
export const GAME_PARAM = "g";
export const MAX_ACTIONS = 600;
export function encodeGame(id: EpisodeId, actions: Action[]): string;
export function decodeGame(text: string | null | undefined): { id: EpisodeId; actions: Action[] } | null;
```

Format: episode position in `EPISODE_IDS`, then actions joined by `.`: `d` (day), `w` (week), `f2` / `f-1` (futures), `c105x2` / `p95x1` (buy), `s3` (sell id 3). URL-safe characters only.

- [ ] Tests: round trip of a mixed list; `null`, empty, unknown episode, garbage tokens, non-integer quantities and more than `MAX_ACTIONS` all return `null`; a decodable link whose replay is refused is reported by `replay` (page shows the error).
- [ ] Implement. Run tests. Commit.

### Task 6: The page, futures only

**Files:**
- Create: `app/trade/page.tsx`, `components/trade/TradeGame.tsx`, `components/trade/PriceChart.tsx`, `components/trade/TradeTicket.tsx`, `components/trade/AccountPanel.tsx`
- Modify: `lib/copy.ts` (new `trade` section), the top navigation, the end of the lesson (one link)

- [ ] Read the Next docs for pages, metadata and client components.
- [ ] `TradeGame` (client): holds the action list; state = `replay`. Saves `{ id, actions }` to `localStorage` under `hedge-lab:trade` inside try/catch; a missing, corrupt or refused save starts a new game. Episode chosen with `Math.random` on first load, after hydration.
- [ ] `PriceChart`: index from day 0 to the current day, context days shaded, no dates on the axis (day numbers only), trade markers.
- [ ] `TradeTicket`: buy/sell futures with a contract count; refusal reasons shown in words.
- [ ] `AccountPanel`: account value, cash, deposit, position, profit and loss; "Next day", "Next week", "New game".
- [ ] Check at 375px, by keyboard, in both modes, with no console errors. Lint, type-check, build. Commit.

### Task 7: Options on the page

**Files:**
- Modify: `components/trade/TradeTicket.tsx`, `components/trade/AccountPanel.tsx`, `lib/copy.ts`

- [ ] Ticket: call or put, the five strikes with today's price each, contract count, total cost. Open options listed with value, days left and a "Sell back" button.
- [ ] Same checks as Task 6. Commit.

### Task 8: Reveal, score, share, go live

**Files:**
- Create: `components/trade/Reveal.tsx`
- Modify: `components/trade/TradeGame.tsx`, `lib/copy.ts`, `README.md`

- [ ] Reveal: commodity and year, chart with real dates and prices, trade markers, roll days and omitted days marked, the limits list from the spec, score against both references, share link (`?g=`), "Play another".
- [ ] A `?g=` link renders the reveal for that game; an invalid one shows the error message and a new-game button.
- [ ] Draft the four episode write-ups with sources and **get Jiho's approval before publishing**.
- [ ] Full checks: all tests, lint, type-check, build, 375px, keyboard, console; lesson page unchanged.
- [ ] Push (auto-deploys), confirm on the live URL.
