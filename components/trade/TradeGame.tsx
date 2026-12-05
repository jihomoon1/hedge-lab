"use client";
// The trading simulator: picks up the game in progress (or a shared result
// from the page address) and shows either the trading screen or the reveal.

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { copy, fill } from "@/lib/copy";
import { CONTEXT_DAYS, episodeLetter, getEpisode } from "@/lib/episodes";
import { decimal, dollars } from "@/lib/format";
import { START_CASH, apply, replay, type Action, type Refusal } from "@/lib/sim";
import { GAME_PARAM, decodeGame } from "@/lib/simShare";
import ChartFrame from "../charts/ChartFrame";
import { useMode } from "../ModeToggle";
import SiteLinks from "../SiteLinks";
import Holdings, { AccountValue, SalePanel, TimeControls } from "./AccountPanel";
import Guide from "./Guide";
import PriceChart from "./PriceChart";
import Reveal from "./Reveal";
import RolePicker from "./RolePicker";
import { markGuideSeen, setActions, setRole, startNewGame, useGame, useGuideSeen, type Game as SavedGame } from "./store";
import TradeTicket, { BUTTON_SOLID } from "./TradeTicket";

const LINK =
  "underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude";

function Shell({ children, intro, compact }: { children?: React.ReactNode; intro: boolean; compact?: boolean }) {
  const mode = useMode();
  const text = copy.trade[mode];
  return (
    <main className="min-h-svh bg-paper text-ink">
      {/* The bottom padding leaves room for the time buttons fixed there on phones. */}
      <div className="mx-auto max-w-7xl px-4 pt-24 pb-36 sm:px-8 lg:pb-24">
        {/* WHY sr-only while trading: the big heading has done its job by then,
            and hiding it keeps the chart and both steps on one screen. */}
        <header className={compact ? "sr-only" : "max-w-3xl"}>
          <p className="text-sm font-medium tracking-wide text-muted uppercase">{text.kicker}</p>
          <h1
            className={`mt-2 font-serif leading-tight text-balance ${
              mode === "desk" ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl"
            }`}
          >
            {text.title}
          </h1>
          {intro && (
            <p className="mt-4 text-lg leading-relaxed">{fill(text.intro, { cash: dollars(START_CASH) })}</p>
          )}
        </header>
        <div className={compact ? "" : "mt-10"}>{children}</div>
        {!compact && <SiteLinks className="mt-16 border-t border-rule pt-6" />}
      </div>
    </main>
  );
}

function Playing({ game, onGuide }: { game: SavedGame; onGuide: () => void }) {
  const mode = useMode();
  const text = copy.trade[mode];
  const episode = getEpisode(game.id);
  const { state, refused } = replay(episode, game.actions);

  if (refused) {
    // Cannot happen through the page's own buttons; recover rather than show a broken game.
    return (
      <button type="button" className={BUTTON_SOLID} onClick={() => startNewGame(game)}>
        {copy.trade.reveal.startNew}
      </button>
    );
  }

  if (state.status !== "playing") {
    return <Reveal episode={episode} state={state} role={game.role} shared={false} onPlayAgain={() => startNewGame(game)} />;
  }

  function act(action: Action): Refusal | undefined {
    const result = apply(episode, state, action);
    if (!result.refused) setActions(game, result.state.actions);
    return result.refused;
  }

  const day = state.day - CONTEXT_DAYS + 1;
  const days = episode.days.length - CONTEXT_DAYS;
  const letter = episodeLetter(game.id);
  const fresh = state.actions.length === 0;
  const title =
    state.actions.length === 0
      ? text.chartTitleStart
      : fill(text.chartTitle, {
          day: String(day),
          days: String(days),
          index: decimal(episode.days[state.day].index, 2),
        });

  return (
    // Phone order: chart, account, step 1 (trade), holdings, with step 2
    // (time) fixed to the bottom of the screen. Desktop: chart and holdings on
    // the left; account, step 1 and step 2 in one column on the right.
    <div className="lg:grid lg:grid-cols-[3fr_2fr] lg:gap-x-12">
      <div className="lg:col-start-1 lg:row-start-1">
        <div className="mb-2 flex items-baseline justify-between gap-4">
          <p className="text-sm font-medium tracking-wide text-muted uppercase">
            <span className="hidden sm:inline">{text.kicker} · </span>
            {fill(copy.trade.episodeLabel, { letter })}
          </p>
          <button type="button" className={`shrink-0 text-sm text-muted hover:text-ink ${LINK}`} onClick={onGuide}>
            {text.guide.reopen}
          </button>
        </div>
        <ChartFrame title={title} footnote={text.chartFootnote} height="h-64 sm:h-80">
          <PriceChart episode={episode} day={state.day} trades={state.trades} />
        </ChartFrame>
      </div>
      <div className="mt-8 space-y-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
        <AccountValue episode={episode} state={state} />
        {/* The goal can be changed until the first move; after that only the producer's sale shows. */}
        {fresh && <RolePicker compact role={game.role} onChange={(role) => setRole(game, role)} />}
        {game.role === "producer" && <SalePanel episode={episode} state={state} />}
        {/* key: a new game starts with a clean ticket */}
        <TradeTicket key={game.id} episode={episode} state={state} onAction={act} />
        <TimeControls onAction={act} />
      </div>
      <div className="mt-10 lg:col-start-1 lg:row-start-2">
        <Holdings episode={episode} state={state} onAction={act} onStartOver={() => startNewGame(game)} />
      </div>
    </div>
  );
}

function Shared({ text }: { text: string }) {
  const game = decodeGame(text);
  const episode = game ? getEpisode(game.id) : null;
  const result = game && episode ? replay(episode, game.actions) : null;
  // A link is only a result if the rules allow every action and the game is over.
  if (!episode || !result || result.refused || result.state.status === "playing") {
    return (
      <div>
        <p className="text-lg">{copy.trade.reveal.badLink}</p>
        <Link href="/trade" className={`${BUTTON_SOLID} mt-4 inline-flex`}>
          {copy.trade.reveal.startNew}
        </Link>
      </div>
    );
  }
  return <Reveal episode={episode} state={result.state} role={game!.role} shared onPlayAgain={() => {}} />;
}

function Game() {
  // A shared result arrives as "?g=..." in the page address.
  const shared = useSearchParams().get(GAME_PARAM);
  const game = useGame();
  const seen = useGuideSeen();
  const [reading, setReading] = useState(false);
  if (shared !== null) {
    return (
      <Shell intro={false}>
        <Shared text={shared} />
      </Shell>
    );
  }
  if (game === null || seen === null) return <Shell intro />;
  const fresh = game.actions.length === 0;
  // First visit: the instructions come before the trading screen. They can be
  // reopened later without losing the game.
  if (reading || (!seen && fresh)) {
    return (
      <Shell intro={false}>
        <Guide
          episode={getEpisode(game.id)}
          role={game.role}
          // Reopened mid-game, the goal can no longer change.
          onRole={fresh ? (role) => setRole(game, role) : undefined}
          onDone={() => {
            markGuideSeen();
            setReading(false);
          }}
        />
      </Shell>
    );
  }
  return (
    <Shell intro={false} compact={replay(getEpisode(game.id), game.actions).state.status === "playing"}>
      <Playing game={game} onGuide={() => setReading(true)} />
    </Shell>
  );
}

export default function TradeGame() {
  // WHY Suspense: the page address is only known in the browser, so the server
  // sends the heading and intro first and the game appears once the page loads.
  return (
    <Suspense fallback={<Shell intro />}>
      <Game />
    </Suspense>
  );
}
