// The lesson: the Hero, then each chapter, shown one at a time. All market
// data is loaded once here and handed down to the chapters.

import type { Metadata } from "next";
import { Fragment } from "react";
import Collar from "@/components/chapters/Collar";
import Curve from "@/components/chapters/Curve";
import Hero from "@/components/chapters/Hero";
import History from "@/components/chapters/History";
import MeetDana from "@/components/chapters/MeetDana";
import Put from "@/components/chapters/Put";
import Swap from "@/components/chapters/Swap";
import ThreeWay from "@/components/chapters/ThreeWay";
import { HedgeProvider } from "@/components/HedgeState";
import Footer, { type FooterDates } from "@/components/Footer";
import LessonSteps, { type LessonStep } from "@/components/LessonSteps";
import LessonLink from "@/components/trade/LessonLink";
import Sandbox from "@/components/chapters/Sandbox";
import VolGauge from "@/components/chapters/VolGauge";
import { copy } from "@/lib/copy";
import {
  curveData,
  heroData,
  historyData,
  loadMarket,
  optionData,
  sandboxData,
  volData,
} from "@/lib/market";

export const metadata: Metadata = { openGraph: { url: "/lesson" } };

/** "Chapter 3 · The futures curve" -> "The futures curve", in both vocabularies. */
const nameOf = (chapter: { plain: { kicker: string }; desk: { kicker: string } }) => ({
  plain: chapter.plain.kicker.split(" · ")[1],
  desk: chapter.desk.kicker.split(" · ")[1],
});

export default async function Lesson() {
  const market = await loadMarket();
  const hero = market ? heroData(market) : null;
  const history = market ? historyData(market) : null;
  const curve = market ? curveData(market) : null;
  const options = market ? optionData(market) : null;
  const vol = market ? volData(market) : null;
  const sandbox = market ? sandboxData(market) : null;

  // The latest date of each feed, for the footer's "Data and sources" list.
  const dates: FooterDates =
    market &&
    market.wtiSpot.length > 0 &&
    market.ovx.length > 0 &&
    market.front.length > 0
      ? {
          futures: market.asOf,
          spot: market.wtiSpot[market.wtiSpot.length - 1].date,
          ovx: market.ovx[market.ovx.length - 1].date,
          tbill: market.tbill3m.date,
        }
      : null;

  // One step per screen, in reading order. A chapter whose data failed to
  // load is left out.
  const steps: LessonStep[] = [
    { id: "start", name: { plain: copy.lesson.start, desk: copy.lesson.start }, node: <Hero data={hero} /> },
  ];
  if (hero) steps.push({ id: "dana", name: nameOf(copy.dana), node: <MeetDana today={hero.settle} asOf={hero.asOf} /> });
  if (history) steps.push({ id: "history", name: nameOf(copy.history), node: <History data={history} /> });
  if (curve) steps.push({ id: "curve", name: nameOf(copy.curve), node: <Curve data={curve} /> });
  if (hero && curve) steps.push({ id: "swap", name: nameOf(copy.swap), node: <Swap curve={curve} today={hero.settle} /> });
  if (options) {
    steps.push(
      { id: "put", name: nameOf(copy.put), node: <Put /> },
      { id: "collar", name: nameOf(copy.collar), node: <Collar /> },
      { id: "three-way", name: nameOf(copy.threeWay), node: <ThreeWay /> },
    );
  }
  if (vol) steps.push({ id: "vol-gauge", name: nameOf(copy.volGauge), node: <VolGauge data={vol} /> });
  if (sandbox) steps.push({ id: "sandbox", name: nameOf(copy.sandbox), node: <Sandbox data={sandbox} /> });

  // WHY the keys: the chapters travel to the browser as a list, and React wants
  // every item in a list to carry a unique name ("key") so it can tell them apart.
  const keyed = steps.map((step) => ({ ...step, node: <Fragment key={step.id}>{step.node}</Fragment> }));
  const lesson = <LessonSteps steps={keyed} end={<LessonLink />} />;

  return (
    <>
      <main className="bg-paper text-ink">
        {/* Chapters 5 to 7 share one hedge: each starts from the one before.
            The provider sits outside the steps so the hedge survives moving
            between chapters. */}
        {options ? <HedgeProvider data={options}>{lesson}</HedgeProvider> : lesson}
      </main>
      <Footer dates={dates} />
    </>
  );
}
