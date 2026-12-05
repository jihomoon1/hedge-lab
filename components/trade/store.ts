"use client";
// Where the game in progress lives: in memory, mirrored to this browser's
// storage so a refresh does not lose it. A game is only an episode and a list
// of actions; the account is rebuilt by replaying them.

import { useSyncExternalStore } from "react";
import { EPISODE_IDS, getEpisode, type EpisodeId } from "@/lib/episodes";
import { replay, type Action, type Role } from "@/lib/sim";
import { decodeGame, encodeGame } from "@/lib/simShare";

export type Game = { id: EpisodeId; role: Role; actions: Action[] };

const STORAGE_KEY = "hedge-lab-trade";

/** undefined until the browser has looked in storage. */
let current: Game | undefined;
const listeners = new Set<() => void>();

function randomEpisode(not?: EpisodeId): EpisodeId {
  const choices = EPISODE_IDS.filter((id) => id !== not);
  return choices[Math.floor(Math.random() * choices.length)];
}

function load(): Game {
  try {
    const saved = decodeGame(window.localStorage.getItem(STORAGE_KEY));
    // A saved game that breaks the rules (edited by hand, or from an older
    // version of the site) is thrown away rather than shown.
    if (saved && !replay(getEpisode(saved.id), saved.actions).refused) return saved;
  } catch {
    // Storage can be blocked in private browsing. The game still works; it
    // just won't survive a refresh.
  }
  return { id: randomEpisode(), role: "trader", actions: [] };
}

function save(game: Game) {
  current = game;
  try {
    window.localStorage.setItem(STORAGE_KEY, encodeGame(game.id, game.actions, game.role));
  } catch {
    // See load().
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(): Game {
  if (!current) current = load();
  return current;
}

/** The game in progress, or null while the page is still being prepared on the server. */
export function useGame(): Game | null {
  return useSyncExternalStore<Game | null>(subscribe, read, () => null);
}

export function setActions(game: Game, actions: Action[]) {
  save({ ...game, actions });
}

/** Switch between the trader's and the producer's goal. Only before the first move. */
export function setRole(game: Game, role: Role) {
  if (game.actions.length === 0) save({ ...game, role });
}

/** Start a fresh game on a different episode from the one just played, with the same goal. */
export function startNewGame(previous?: Game) {
  save({ id: randomEpisode(previous?.id), role: previous?.role ?? "trader", actions: [] });
}

// Whether this browser has been through the instruction screens ----------------

const GUIDE_KEY = "hedge-lab-trade-guide";
let guideSeen: boolean | undefined;

function readGuide(): boolean {
  if (guideSeen === undefined) {
    try {
      guideSeen = window.localStorage.getItem(GUIDE_KEY) === "1";
    } catch {
      guideSeen = false; // See load().
    }
  }
  return guideSeen;
}

/** True once the instructions have been read here. Null while the page is still being prepared on the server. */
export function useGuideSeen(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, readGuide, () => null);
}

export function markGuideSeen() {
  guideSeen = true;
  try {
    window.localStorage.setItem(GUIDE_KEY, "1");
  } catch {
    // See load().
  }
  listeners.forEach((listener) => listener());
}
