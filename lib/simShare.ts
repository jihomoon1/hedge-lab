// Turn a simulator game into a short piece of text for a link, and back.
//
// A link carries only the episode and the list of actions. The result screen
// is recalculated from them, so a shared score always follows the rules.
//
// Format: the episode's position in EPISODE_IDS (followed by "h" when the
// game was played as a producer hedging a sale), then one token per action,
// joined by dots. Example: "0.f2.w.p95x1.w.s1.d"
//   d        next day
//   w        next week
//   f2, f-1  buy 2 / sell 1 futures contracts
//   c105x2   buy 2 calls struck at 105
//   p95x1    buy 1 put struck at 95
//   s3       sell back option number 3

import { EPISODE_IDS, type EpisodeId } from "./episodes";
import type { Action, Role } from "./sim";

export const GAME_PARAM = "g";
/** More actions than any real game needs; a longer link is rejected. */
export const MAX_ACTIONS = 600;

function encodeAction(action: Action): string {
  switch (action.kind) {
    case "advance":
      return action.days === 1 ? "d" : "w";
    case "futures":
      return `f${action.contracts}`;
    case "buyOption":
      return `${action.type === "call" ? "c" : "p"}${action.strike}x${action.contracts}`;
    case "sellOption":
      return `s${action.id}`;
  }
}

function decodeAction(token: string): Action | null {
  if (token === "d") return { kind: "advance", days: 1 };
  if (token === "w") return { kind: "advance", days: 5 };
  let match = /^f(-?[1-9]\d{0,3})$/.exec(token);
  if (match) return { kind: "futures", contracts: Number(match[1]) };
  match = /^([cp])([1-9]\d{0,5})x([1-9]\d{0,3})$/.exec(token);
  if (match) {
    return {
      kind: "buyOption",
      type: match[1] === "c" ? "call" : "put",
      strike: Number(match[2]),
      contracts: Number(match[3]),
    };
  }
  match = /^s([1-9]\d{0,3})$/.exec(token);
  if (match) return { kind: "sellOption", id: Number(match[1]) };
  return null;
}

export function encodeGame(id: EpisodeId, actions: Action[], role: Role = "trader"): string {
  const head = `${EPISODE_IDS.indexOf(id)}${role === "producer" ? "h" : ""}`;
  return [head, ...actions.map(encodeAction)].join(".");
}

/**
 * Read a game back from link text. Returns null for anything malformed.
 * Whether the actions are allowed by the rules is for `replay` to decide.
 */
export function decodeGame(
  text: string | null | undefined,
): { id: EpisodeId; role: Role; actions: Action[] } | null {
  if (!text) return null;
  const [head, ...tokens] = text.split(".");
  const match = /^(\d)(h?)$/.exec(head);
  if (!match) return null;
  const id = EPISODE_IDS[Number(match[1])];
  const role: Role = match[2] ? "producer" : "trader";
  if (!id) return null;
  if (tokens.length > MAX_ACTIONS) return null;
  const actions: Action[] = [];
  for (const token of tokens) {
    const action = decodeAction(token);
    if (!action) return null;
    actions.push(action);
  }
  return { id, role, actions };
}
