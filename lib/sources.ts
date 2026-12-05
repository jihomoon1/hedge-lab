// Where the site's statements about real events and real practice come from.
// Each page below was opened and read against the sentence it supports
// (checked December 5, 2026). Prices and dates are not from these pages: they
// come from the site's own saved price data.

import type { EpisodeId } from "./episodes";

export type Source = { title: string; publisher: string; url: string };

const CRS_OIL_2008: Source = {
  title: "Gasoline and Oil Prices (report RL34625, October 2008)",
  publisher: "Congressional Research Service",
  url: "https://www.everycrsreport.com/reports/RL34625.html",
};
const EIA_NEGATIVE: Source = {
  title: "Low liquidity and limited available storage pushed WTI crude oil futures prices below zero (April 27, 2020)",
  publisher: "U.S. Energy Information Administration",
  url: "https://www.eia.gov/todayinenergy/detail.php?id=43495",
};

/** Sources for the simulator's "what really happened" write-ups. */
export const EPISODE_SOURCES: Record<EpisodeId, Source[]> = {
  "oil-2008": [
    CRS_OIL_2008,
    {
      title: "Factors Influencing Oil Prices: A Survey of the Current State of Knowledge (2011)",
      publisher: "Ederington and others, published by the U.S. Energy Information Administration",
      url: "https://www.eia.gov/finance/markets/reports_presentations/factors_influencing_oil_prices.pdf",
    },
    {
      title: "The Great Recession and Its Aftermath",
      publisher: "Federal Reserve History",
      url: "https://www.federalreservehistory.org/essays/great-recession-and-its-aftermath",
    },
  ],
  "oil-2020": [
    {
      title: "Crude oil prices briefly traded below $0 in spring 2020 but have since been mostly flat (January 5, 2021)",
      publisher: "U.S. Energy Information Administration",
      url: "https://www.eia.gov/todayinenergy/detail.php?id=46336",
    },
    {
      title: "Why the Current Saudi-Russia Oil Price War Is Not Déjà Vu (March 10, 2020)",
      publisher: "Council on Foreign Relations",
      url: "https://www.cfr.org/articles/why-current-saudi-russia-oil-price-war-not-deja-vu",
    },
    EIA_NEGATIVE,
    {
      title: "OPEC+ agreement to reduce production contributes to global oil market rebalancing (September 23, 2020)",
      publisher: "U.S. Energy Information Administration",
      url: "https://www.eia.gov/todayinenergy/detail.php?id=45236",
    },
  ],
  "corn-2008": [
    {
      title: "Corn Prices Near Record High, But What About Food Costs? (February 1, 2008)",
      publisher: "USDA Economic Research Service",
      url: "https://www.ers.usda.gov/amber-waves/2008/february/corn-prices-near-record-high-but-what-about-food-costs",
    },
    {
      title: "Midwest Floods of 2008: Potential Impact on Agriculture (report RL34583, August 2008)",
      publisher: "Congressional Research Service",
      url: "https://www.everycrsreport.com/reports/RL34583.html",
    },
  ],
  "corn-2012": [
    {
      title: "Drought and heat in 2012 lowered U.S. corn yields by more than 40 bushels per acre (August 15, 2013)",
      publisher: "USDA Economic Research Service",
      url: "https://www.ers.usda.gov/data-products/charts-of-note/76883",
    },
    {
      title: "Today in Energy, August 30, 2012 (USDA corn crop projections for June, July and August)",
      publisher: "U.S. Energy Information Administration",
      url: "https://www.eia.gov/todayinenergy/detail.php?id=7770",
    },
  ],
  "wheat-2022": [
    {
      title: "U.S. wheat prices surge in wake of Russia-Ukraine conflict (April 22, 2022)",
      publisher: "USDA Economic Research Service",
      url: "https://www.ers.usda.gov/data-products/charts-of-note/103793",
    },
    {
      title: "Agricultural markets in Russia and Ukraine",
      publisher: "USDA Economic Research Service",
      url: "https://www.ers.usda.gov/newsroom/trending-topics/agricultural-markets-in-russia-and-ukraine",
    },
    {
      title: "Black Sea grain exports deal 'a beacon of hope' amid Ukraine war (July 22, 2022)",
      publisher: "UN News",
      url: "https://news.un.org/en/story/2022/07/1123062",
    },
  ],
  "gas-2005": [
    {
      title: "The Impact of Tropical Cyclones on Gulf of Mexico Crude Oil and Natural Gas Production (June 2006)",
      publisher: "U.S. Energy Information Administration",
      url: "https://www.eia.gov/naturalgas/archive/hurricanes.pdf",
    },
    {
      title: "Natural Gas Weekly Update, December 15, 2005",
      publisher: "U.S. Energy Information Administration",
      url: "https://www.eia.gov/naturalgas/weekly/archivenew_ngwu/2005/12_15/ngupdate.asp",
    },
    {
      title: "Natural Gas Weekly Update, December 22, 2005",
      publisher: "U.S. Energy Information Administration",
      url: "https://www.eia.gov/naturalgas/weekly/archivenew_ngwu/2005/12_22/ngupdate.asp",
    },
  ],
};

/** Sources for the "How real producers differ" points on the About page, by the key each point names. */
export const ABOUT_SOURCES: Record<string, Source> = {
  occ: {
    title: "Comptroller's Handbook: Oil and Gas Exploration and Production Lending (2018)",
    publisher: "Office of the Comptroller of the Currency",
    url: "https://www.occ.gov/publications-and-resources/publications/comptrollers-handbook/files/oil-gas-exploration-prod-lending/pub-ch-oil-and-gas.pdf",
  },
  columbia: {
    title: "Reserve Base Lending and the Outlook for Shale Oil and Gas Finance (May 2017)",
    publisher: "Columbia University Center on Global Energy Policy",
    url: "https://www.energypolicy.columbia.edu/publications/reserve-base-lending-and-the-outlook-for-shale-oil-and-gas-finance/",
  },
  cftc: {
    title: "CFTC Glossary: Margin Call, Variation Margin",
    publisher: "Commodity Futures Trading Commission",
    url: "https://www.cftc.gov/LearnAndProtect/AdvisoriesAndArticles/CFTCGlossary/index.htm",
  },
  form10k: {
    title: "Form 10-K, Item 7A",
    publisher: "Securities and Exchange Commission",
    url: "https://www.sec.gov/files/form10-k.pdf",
  },
  item305: {
    title: "Regulation S-K, Item 305 (17 CFR 229.305)",
    publisher: "Cornell Law School Legal Information Institute",
    url: "https://www.law.cornell.edu/cfr/text/17/229.305",
  },
  asc815: {
    title: "Derivatives and hedging: disclosure (guide to ASC 815)",
    publisher: "PwC, an accounting firm's guide; the rule text itself is not free to read",
    url: "https://viewpoint.pwc.com/dt/us/en/pwc/accounting_guides/financial_statement_/financial_statement___18_US/chapter_19_derivativ_US/195_disclosure_US.html",
  },
};

/** Sources for the events pinned on the lesson's price-history chart. The 2026 event has not been source-checked. */
export const HISTORY_SOURCES: Source[] = [
  CRS_OIL_2008,
  {
    title: "Crude oil prices down sharply in fourth quarter of 2014 (January 6, 2015)",
    publisher: "U.S. Energy Information Administration",
    url: "https://www.eia.gov/todayinenergy/detail.php?id=19451",
  },
  EIA_NEGATIVE,
  {
    title: "Crude oil prices rise above $100 per barrel after Russia's further invasion into Ukraine (March 4, 2022)",
    publisher: "U.S. Energy Information Administration",
    url: "https://www.eia.gov/todayinenergy/detail.php?id=51498",
  },
];
