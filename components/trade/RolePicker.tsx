"use client";
// The choice between the simulator's two goals: trade for profit, or play a
// producer protecting a sale. Shown in the instructions and, until the first
// move, on the trading screen.

import { copy, fill } from "@/lib/copy";
import { dollars } from "@/lib/format";
import { PRODUCER_UNITS, START_CASH, type Role } from "@/lib/sim";
import { useMode } from "../ModeToggle";

const ROLES: Role[] = ["trader", "producer"];

type Props = {
  role: Role;
  onChange: (role: Role) => void;
  /** On the trading screen: two small buttons, with only the chosen goal explained. */
  compact?: boolean;
};

export default function RolePicker({ role, onChange, compact }: Props) {
  const text = copy.trade[useMode()].goal;
  const values = { cash: dollars(START_CASH), units: PRODUCER_UNITS.toLocaleString("en-US") };
  const body = (r: Role) => fill(r === "trader" ? text.traderBody : text.producerBody, values);
  return (
    <div>
      {compact && <p className="mb-2 text-sm font-medium text-muted">{text.label}</p>}
      <div role="radiogroup" aria-label={text.label} className={compact ? "flex gap-2" : "grid gap-3 sm:grid-cols-2"}>
        {ROLES.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={role === r}
            onClick={() => onChange(r)}
            className={`rounded-lg border text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude ${
              compact ? "min-h-11 flex-1 px-4 text-sm font-medium" : "p-4"
            } ${role === r ? "border-ink bg-ink/10" : "border-rule hover:border-ink"}`}
          >
            <span className={compact ? "" : "block font-serif text-xl"}>{r === "trader" ? text.trader : text.producer}</span>
            {!compact && <span className="mt-1 block text-sm leading-relaxed text-muted">{body(r)}</span>}
          </button>
        ))}
      </div>
      {compact && <p className="mt-2 text-sm leading-relaxed text-muted">{body(role)}</p>}
    </div>
  );
}
