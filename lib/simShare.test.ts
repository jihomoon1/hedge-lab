import { describe, expect, it } from "vitest";
import { getEpisode } from "./episodes";
import { replay, type Action } from "./sim";
import { MAX_ACTIONS, decodeGame, encodeGame } from "./simShare";

const actions: Action[] = [
  { kind: "futures", contracts: 2 },
  { kind: "advance", days: 5 },
  { kind: "buyOption", type: "put", strike: 95, contracts: 1 },
  { kind: "buyOption", type: "call", strike: 105, contracts: 12 },
  { kind: "advance", days: 1 },
  { kind: "futures", contracts: -3 },
  { kind: "sellOption", id: 1 },
];

describe("game links", () => {
  it("writes a short, URL-safe text", () => {
    const text = encodeGame("corn-2012", actions);
    expect(text).toBe("0.f2.w.p95x1.c105x12.d.f-3.s1");
    expect(encodeURIComponent(text)).toBe(text);
  });

  it("reads back exactly what was written", () => {
    expect(decodeGame(encodeGame("oil-2020", actions))).toEqual({ id: "oil-2020", actions });
    expect(decodeGame(encodeGame("oil-2008", []))).toEqual({ id: "oil-2008", actions: [] });
  });

  it.each([
    null,
    undefined,
    "",
    "9.d", // no such episode
    "x.d",
    "0.z",
    "0.f0",
    "0.f1.5",
    "0.f",
    "0.c105",
    "0.c105x0",
    "0.c-5x1",
    "0.s0",
    "0..d",
    "0.d ",
    "0.f99999",
  ])("rejects %j", (text) => {
    expect(decodeGame(text)).toBeNull();
  });

  it("rejects a link with too many actions", () => {
    const many = (n: number) => "0" + ".d".repeat(n);
    expect(decodeGame(many(MAX_ACTIONS))).not.toBeNull();
    expect(decodeGame(many(MAX_ACTIONS + 1))).toBeNull();
  });

  it("leaves rule-breaking links for replay to refuse", () => {
    // Well-formed, but 50 contracts need a $500,000 deposit.
    const game = decodeGame("0.f50.w")!;
    expect(game).not.toBeNull();
    expect(replay(getEpisode(game.id), game.actions).refused).toBe("noCash");
    // Selling the same option twice.
    const twice = decodeGame("0.s1")!;
    expect(replay(getEpisode(twice.id), twice.actions).refused).toBe("noSuchOption");
  });
});
