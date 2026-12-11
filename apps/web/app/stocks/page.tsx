import type { Metadata } from "next";
import { PageHero, PageShell, Block } from "@/components/site/PageShell";
import { MarketBoard } from "@/components/market/Board";
import { StocksTable } from "@/components/market/StocksTable";
import { NIFTY50, NIFTY50_SOURCE } from "@/lib/nifty50";

export const metadata: Metadata = { title: "Indian Stocks", description: "All NIFTY 50 stocks with delayed prices, day range and volume, gainers and losers, NSE/BSE sessions and corporate news.", alternates: { canonical: "/stocks/" } };

export default function Page() {
  const industries = [...new Set(NIFTY50.map((r) => r[2]))].sort();
  return (
    <PageShell>
      <PageHero eyebrow="Stocks · NSE" title="Indian equities, at institutional depth." sub="Every NIFTY 50 constituent with real delayed prices, day range and volume, sortable and searchable, plus scanners and charts. Refreshed every 5–10 minutes while NSE is open." />
      <MarketBoard chart={{ defaultId: "NSE:RELIANCE", title: "Stock chart", sub: "Pick any symbol in the table below to chart it: 5-minute and 15-minute candles for the last five sessions, daily candles for a year." }} overview={{ only: ["india", "stocks"], title: "Indian indices and heavyweights" }} movers={{ tabs: ["nse-g", "nse-l", "act", "vol", "volat"], title: "NIFTY 50 scanners" }} sessions={{ regions: ["india"], title: "NSE · BSE sessions" }} news={{ initial: "stocks", title: "Stocks & corporate news" }}>
        <Block eyebrow="NIFTY 50" title="All 50 constituents" sub={`${NIFTY50.length} companies across ${industries.length} industries. Constituents: ${NIFTY50_SOURCE.label}, as of ${NIFTY50_SOURCE.asOf}. Prices: Yahoo Finance → CNBC → Moneycontrol → NSE.`}>
          <StocksTable />
          <p className="mt-3 text-[11px] text-subtle"><a href={NIFTY50_SOURCE.url} className="underline" target="_blank" rel="noopener noreferrer">Constituent source</a> · Delayed data for information and education only; not investment advice.</p>
        </Block>
      </MarketBoard>
    </PageShell>
  );
}
