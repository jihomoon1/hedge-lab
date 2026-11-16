# Trading simulator: design

Date: November 16, 2026
Status: waiting for Jiho's review

## Goal

Add a trading simulator to Hedge Lab. A visitor with about five minutes gets
pretend money, trades through a real historical episode in oil or corn without
knowing which one it is, and learns at the end what market they were in and how
they did.

The existing hedging lesson stays as it is. The simulator is a new page.

## Decisions made with Jiho

| Question | Decision |
| --- | --- |
| Lesson or simulator? | A trading simulator, added alongside the lesson |
| Who is it for? | A visitor with about five minutes; no login |
| What can they trade? | Long or short futures; buy calls and puts (no selling options) |
| Which episodes? | Oil 2008, oil 2020, corn 2008, corn 2012 |
| Do they know the episode? | No. Blind during play, revealed at the end |
| Negative oil price day | Keep the 2020 episode; leave out April 20, 2020, and say so at the reveal |

## Out of scope

- Accounts, logins, a database, leaderboards
- Selling options, collars, three-ways or other multi-leg structures
- Commodities other than oil and corn
- Fees, and a gap between buying and selling prices
- Live or current-day trading

## What a visit looks like

1. **Start.** The page is `/trade`, linked from the top menu and from the end
   of the lesson. The visitor gets $100,000.00 of pretend money and one of four
   episodes chosen at random, labelled only "Episode A" to "Episode D". The
   chart shows the first 30 trading days as context; these days cannot be
   traded.
2. **Play.** Time moves only on a click: "Next day" or "Next week" (five
   trading days). An episode is one calendar year, about 250 trading days, so
   about 220 playable days, or roughly 44 weekly clicks.
3. **Trade.** At any step the visitor can buy or sell futures, or buy a call or
   a put. A panel shows cash, the deposit set aside, open positions, and profit
   and loss.
4. **Risk.** If the account's total value reaches zero, the episode ends early
   with "account blown up".
5. **Reveal.** The page names the commodity and year, redraws the chart with
   real dates and real prices, marks the visitor's trades on it, marks any days
   left out or adjusted, and explains what drove the market in two or three
   sentences.
6. **Score.** The final account value is shown next to two reference points:
   doing nothing ($100,000.00) and buying one futures contract on the first
   playable day and holding it to the end.
7. **Share.** A link reproduces the result screen.
8. **Two vocabularies.** The Plain English and Desk Speak switch works on this
   page as it does in the lesson.

## Data

- **Source.** Yahoo Finance daily closes for the front-month continuous series:
  `CL=F` (oil) and `ZC=F` (corn). Checked on November 16, 2026: daily history
  is available from mid-2000 for both.
- **Interest rate.** The 3-month Treasury bill rate (FRED `DTB3`) for each day
  of each episode. The option formula needs it. This was not discussed in chat;
  it follows what the lesson already does.
- **Storage.** A one-off script, `scripts/fetch-episodes.ts`, fetches the four
  windows and writes `data/episodes.json`, which is committed to the project.
  The simulator reads only that file. Nothing refreshes daily.
- **Windows.** Each episode is the calendar year named: the first trading day
  of January to the last trading day of December (2008 and 2020 for oil, 2008
  and 2012 for corn).
- **Missing days.** A day with no close in the source is left out. Nothing is
  filled in or estimated.

### The trading index

The visitor does not trade raw prices. Each episode is turned into an index:

1. Take the raw daily closes.
2. Remove April 20, 2020 from the oil 2020 episode.
3. Work out each day's percentage change from the day before.
4. On a contract-switch day, set that day's change to zero (see below).
5. Build the index from those changes, scaled so the first playable day is
   exactly 100.

All trading, profit and loss, and option pricing use this index. Real prices
appear only at the reveal.

WHY: the index hides which market it is, makes all four episodes the same size
to trade, and removes price jumps that are not real market moves.

### Contract-switch days

The free history is a chain of one-month contracts joined end to end. When the
chain moves to the next contract, the price can jump even though the market did
not move. For corn this is large between the old crop and the new crop.

- Switch days are worked out from the exchange's published last-trading-day
  rules for each contract and saved in the episode file.
- Phase 1 checks those days against the actual data. If the jumps in the data
  do not line up with the rule, work stops and the mismatch is reported to
  Jiho. No dates are guessed.
- The cost of this approach: the real market move on a switch day is also set
  to zero. That is a stated limitation.

## Rules

### Account

- Starting cash: $100,000.00.
- Account value = cash + profit or loss on open futures + current value of
  open options.
- The account is blown up when its value is zero or less. The episode ends, all
  positions are closed, and the value is shown as $0.00.
- "Next week" is processed one day at a time, so expiry and the blown-up check
  happen on the right day.

### Futures

- One contract gains or loses $1,000.00 for each 1-point move in the index. At
  an index of 100, one contract controls $100,000.00 of the commodity.
- The visitor can be long (profit when the price rises) or short (profit when
  it falls). Opening a position costs nothing.
- Deposit: 10% of the position's value at the current price is set aside from
  cash and cannot be used for other trades. A trade is refused if cash not
  already set aside cannot cover the deposit.
- Example: long 2 contracts at 100. Deposit = 2 × 100 × $1,000 × 10% =
  $20,000.00. The index moves to 97. Loss = 2 × (97 − 100) × $1,000 =
  ($6,000.00).
- Open futures are closed at the final day's index when the episode ends.

### Options

- The visitor can only buy options: a call (pays when the price ends above the
  strike) or a put (pays when it ends below).
- Five strikes are offered at each step: 90%, 95%, 100%, 105% and 110% of the
  current index, each rounded to the nearest whole number.
- One option contract covers 1,000 units, matching one futures contract.
- Expiry: 63 trading days after purchase (about three months), or the last day
  of the episode if that comes first.
- Price: Black-76 (`black76Call` and `black76Put` in `lib/pricing.ts`).
  - F = the current index
  - K = the strike
  - vol = 30-day realized vol of the index (`realizedVol`, 21 trading days),
    the same measure the lesson uses
  - T = trading days to expiry ÷ 252
  - r = that day's 3-month T-bill rate
- The premium is paid from cash when bought. A trade is refused if free cash
  cannot cover it.
- An option can be sold back at any step at the formula's price for that day.
- At expiry it pays its worth: for a call, max(index − strike, 0) × 1,000 per
  contract; for a put, max(strike − index, 0) × 1,000. Otherwise nothing.

### Score

- Result = final account value − $100,000.00, in dollars and as a percentage.
- Reference 1, doing nothing: $100,000.00.
- Reference 2, buy and hold: one long futures contract from the first playable
  day (index 100) to the last day. Its result is (final index − 100) × $1,000.
- Totals are rounded to whole cents first and differences are taken from the
  rounded totals, so every number on screen adds up. This is the same rule the
  stress test uses.

## Limits stated on the page

1. **Option prices are estimates.** There is no free history of what options
   cost on a given past day, so they are priced from recent price swings. Real
   options in a panic cost more than shown.
2. **Contract-switch days** show no profit or loss, as described above.
3. **One day is left out** of the oil 2020 episode: April 20, 2020, when the
   contract closed below zero. The option formula cannot handle a negative
   price.
4. **No trading costs.** No fees and no gap between buying and selling prices.
5. **Flat vol.** One vol is used for every strike, as in the lesson.
6. **Blind is not secret.** Someone technical could read the page's code and
   identify the episode. This is a learning game, not a competition.

## How it is built

### New files

| File | Purpose |
| --- | --- |
| `scripts/fetch-episodes.ts` | One-off: fetch the four windows and write the episode file |
| `data/episodes.json` | Saved closes, rates, switch days and left-out days for each episode |
| `lib/episodes.ts` | Read the file; build the trading index from raw closes |
| `lib/sim.ts` | The rules engine: account + action + next day → new account. No screen code |
| `lib/simShare.ts` | Turn an episode and a list of trades into a link, and back |
| `app/trade/page.tsx` | The page |
| `components/trade/` | Price chart, trade ticket, account panel, reveal screen |

Each `lib` file gets a matching test file.

### Reused

- `lib/pricing.ts`: Black-76 and realized vol, unchanged.
- `lib/copy.ts`: all simulator text, in both modes, including the four episode
  write-ups.
- `lib/format.ts`, the chart styling in `components/charts/`, `ModeToggle`,
  `Term`.

### The rules engine

`lib/sim.ts` is a set of pure functions: the same inputs always give the same
outputs, and nothing is read from the screen or the network.

- State: the current day, cash, futures position (contracts and average entry
  price), open options (type, strike, contracts, expiry day, price paid), the
  list of trades made, and a status of playing, finished or blown up.
- Actions: trade futures, buy an option, sell an option back, advance one day.
- A refused action returns the unchanged state and a reason the page can show.

WHY: with the math separate from the display, every rule can be tested with
hand-worked numbers.

### Saving and sharing

- A game in progress is saved in the visitor's browser (`localStorage`) as the
  episode and the list of actions. The state is rebuilt by replaying them. If
  storage is unavailable the game still works; it just does not survive a
  refresh.
- A share link carries the episode and the list of trades. The result screen
  is recalculated from them, so a shared score always follows the rules. A
  malformed or impossible link shows a plain "this link doesn't work" message
  and a button to start a new game.

### Episode write-ups

Each reveal needs two or three sentences on what drove the market. These are
published under Jiho's name, so I draft them with sources and Jiho approves the
wording before they go live.

## Checks

- Unit tests with hand-worked numbers for: building the index, switch days,
  the left-out day, futures profit and loss, the deposit and refused trades,
  option price, selling back, expiry payout, the blown-up case, weekly steps
  matching five daily steps, the score, and share links in both directions.
- All existing tests still pass.
- Lint, type-check and production build.
- Layout at phone width (375px) with no sideways scrolling.
- Every control usable by keyboard, with visible focus.
- No console errors or warnings, locally and on the live site.
- The lesson page is unchanged.

## Build order

1. Episode data, the trading index and the rules engine, with tests. Report
   the switch-day check and each episode's start, high, low and end to Jiho.
2. The playable page with futures only.
3. Options.
4. Reveal, score and share link; episode write-ups approved; polish; go live.
