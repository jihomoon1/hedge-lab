// The About page: what the site is, what is invented, how real producers
// differ from the lesson, how every number is worked out, and what is left out.

import type { Metadata } from "next";
import RichText from "@/components/RichText";
import SiteLinks from "@/components/SiteLinks";
import { copy, fill } from "@/lib/copy";
import { DANA } from "@/lib/dana";
import { decimal, dollars, pct, price } from "@/lib/format";
import { black76Put, normCdf } from "@/lib/pricing";
import { ABOUT_SOURCES, EPISODE_SOURCES, HISTORY_SOURCES, type Source } from "@/lib/sources";

export const metadata: Metadata = {
  title: copy.about.metaTitle,
  description: copy.about.metaDescription,
  openGraph: { title: copy.about.metaTitle, description: copy.about.metaDescription, url: "/about" },
};

const LINK =
  "underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crude";
const H2 = "mt-14 font-serif text-2xl sm:text-3xl";
const H3 = "mt-8 font-serif text-xl";
const LIST = "mt-3 list-disc space-y-2 pl-5 leading-relaxed";

function SourceLink({ source }: { source: Source }) {
  return (
    <a href={source.url} target="_blank" rel="noreferrer" className={LINK}>
      {source.title}
    </a>
  );
}

// The worked example's inputs. Made up, and fixed, so the page always shows
// the same arithmetic; the result is computed by the site's own pricing code.
const EXAMPLE = { F: 70, K: 65, sigma: 0.35, months: 6, r: 0.04 };

export default function AboutPage() {
  const text = copy.about;
  const { F, K, sigma, months, r } = EXAMPLE;
  const T = months / 12;
  const volRootT = sigma * Math.sqrt(T);
  const d1 = (Math.log(F / K) + (sigma * sigma * T) / 2) / volRootT;
  const d2 = d1 - volRootT;
  const discount = Math.exp(-r * T);
  const put = black76Put(F, K, sigma, T, r);
  const putCents = Math.round(put * 100) / 100;
  const n = (x: number, digits = 4) => decimal(x, digits);
  const values = {
    F: price(F),
    K: price(K),
    sigma: pct(sigma, 0),
    r: pct(r, 0),
    months: String(months),
    put: price(putCents),
    total: dollars(putCents * DANA.volume * months),
  };
  // Every step of the example, in the order you would do it by hand.
  const steps = [
    `T = ${months} ÷ 12 = ${n(T, 2)} years`,
    `σ√T = ${n(sigma, 2)} × √${n(T, 2)} = ${n(volRootT)}`,
    `d1 = [ln(${F} ÷ ${K}) + ${n(sigma, 2)}² × ${n(T, 2)} ÷ 2] ÷ ${n(volRootT)} = [${n(Math.log(F / K))} + ${n((sigma * sigma * T) / 2)}] ÷ ${n(volRootT)} = ${n(d1)}`,
    `d2 = d1 − σ√T = ${n(d1)} − ${n(volRootT)} = ${n(d2)}`,
    `N(−d1) = ${n(normCdf(-d1))} and N(−d2) = ${n(normCdf(-d2))}`,
    `e^(−rT) = e^(−${n(r, 2)} × ${n(T, 2)}) = ${n(discount)}`,
    `Put = ${n(discount)} × [${K} × ${n(normCdf(-d2))} − ${F} × ${n(normCdf(-d1))}] = ${n(discount)} × ${n(K * normCdf(-d2) - F * normCdf(-d1))} = ${n(put)}`,
  ];

  const episodeSources = Object.values(EPISODE_SOURCES).flat();
  const eventSources = [...HISTORY_SOURCES, ...episodeSources].filter(
    (source, i, all) => all.findIndex((other) => other.url === source.url) === i,
  );

  return (
    <main className="min-h-svh bg-paper text-ink">
      <article className="mx-auto max-w-3xl px-4 pt-28 pb-24 text-lg sm:px-8">
        <h1 className="font-serif text-4xl leading-tight text-balance sm:text-5xl">{text.title}</h1>
        <p className="mt-4 text-sm text-muted">{text.reviewed}</p>

        <h2 className={H2}>{text.whatTitle}</h2>
        {text.what.map((paragraph) => (
          <p key={paragraph} className="mt-3 leading-relaxed">
            {paragraph}
          </p>
        ))}

        <h2 className={H2}>{text.danaTitle}</h2>
        {text.dana.map((paragraph) => (
          <p key={paragraph} className="mt-3 leading-relaxed">
            {paragraph}
          </p>
        ))}

        <h2 className={H2}>{text.realTitle}</h2>
        <p className="mt-3 leading-relaxed">{text.realIntro}</p>
        <ul className={LIST}>
          {text.real.map((point) => {
            const sources = point.sources.map((key) => ABOUT_SOURCES[key]).filter(Boolean);
            return (
              <li key={point.text}>
                <RichText text={point.text} />
                {sources.length > 0 && (
                  <span className="mt-1 block text-sm text-muted">
                    {text.sourcesFor}{" "}
                    {sources.map((source, i) => (
                      <span key={source.url}>
                        {i > 0 && "; "}
                        <SourceLink source={source} /> ({source.publisher})
                      </span>
                    ))}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-4 leading-relaxed">
          {text.realLook}{" "}
          <a href={text.edgarUrl} target="_blank" rel="noreferrer" className={LINK}>
            {text.edgar}
          </a>
        </p>

        <h2 className={H2}>{text.mathTitle}</h2>
        <p className="mt-3 leading-relaxed">{text.mathIntro}</p>

        <h3 className={H3}>{text.optionTitle}</h3>
        <p className="mt-3 leading-relaxed">{text.optionBody}</p>
        <ul className={LIST}>
          {text.inputs.map((input) => (
            <li key={input}>
              <RichText text={input} />
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm font-medium text-muted">{text.formulaLabel}</p>
        <div className="num mt-2 overflow-x-auto rounded-lg border border-rule p-4 text-base leading-loose whitespace-nowrap">
          <p>d1 = [ln(F ÷ K) + σ²T ÷ 2] ÷ (σ√T)</p>
          <p>d2 = d1 − σ√T</p>
          <p>Put = e^(−rT) × [K × N(−d2) − F × N(−d1)]</p>
        </div>

        <h3 className={H3}>{text.exampleTitle}</h3>
        <p className="mt-3 leading-relaxed">{fill(text.exampleIntro, values)}</p>
        <ol className="num mt-3 space-y-1.5 overflow-x-auto rounded-lg border border-rule p-4 text-base whitespace-nowrap">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-3 leading-relaxed">{fill(text.exampleResult, values)}</p>

        <h3 className={H3}>{text.otherTitle}</h3>
        <ul className={LIST}>
          {text.other.map((line) => (
            <li key={line}>
              <RichText text={line} />
            </li>
          ))}
        </ul>

        <h2 className={H2}>{text.limitsTitle}</h2>
        <ul className={LIST}>
          {text.limits.map((line) => (
            <li key={line}>
              <RichText text={line} />
            </li>
          ))}
        </ul>

        <h2 className={H2}>{text.simLimitsTitle}</h2>
        <ul className={LIST}>
          {copy.trade.reveal.limits.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>

        <h2 className={H2}>{text.sourcesTitle}</h2>
        <p className="mt-3 text-base leading-relaxed text-muted">{copy.footer.asOf}</p>
        <ul className={`${LIST} text-base`}>
          {copy.footer.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer" className={LINK}>
                {source.name}
              </a>
              : {source.detail}
            </li>
          ))}
        </ul>

        {eventSources.length > 0 && (
          <>
            <h3 className={H3}>{text.historySourcesTitle}</h3>
            <ul className={`${LIST} text-base`}>
              {eventSources.map((source) => (
                <li key={source.url}>
                  <SourceLink source={source} />, {source.publisher}
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="mt-14 border-t border-rule pt-6 text-sm text-muted">
          {copy.footer.builtBy} · {copy.footer.disclaimer}
        </p>
        <SiteLinks className="mt-4" />
      </article>
    </main>
  );
}
