// The trading simulator page. Everything interactive is in TradeGame; this
// file only sets the titles.

import type { Metadata } from "next";
import ModeToggle from "@/components/ModeToggle";
import TradeGame from "@/components/trade/TradeGame";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.trade.meta.title,
  description: copy.trade.meta.description,
  openGraph: {
    title: copy.trade.meta.title,
    description: copy.trade.meta.description,
    url: "/trade",
  },
};

export default function TradePage() {
  return (
    <>
      <ModeToggle />
      <TradeGame />
    </>
  );
}
