import type { Metadata } from "next";
import Link from "next/link";
import { PageHero, PageShell, Block } from "@/components/site/PageShell";
import { MarketBoard } from "@/components/market/Board";

export const metadata: Metadata = { title: "Derivatives", description: "The underlyings of India's index derivatives — NIFTY 50, BANK NIFTY, FINNIFTY and India VIX — with charts, sessions, F&O basics and risk disclosures.", alternates: { canonical: "/derivatives/" } };

const BASICS = [
  ["Futures", "An obligation to buy or sell the underlying at a set price on expiry. Marked to market daily; margin is required up front."],
  ["Options", "The right, not the obligation, to buy (call) or sell (put) at the strike. NSE index options are European-style and cash-settled."],
  ["Lot sizes & expiries", "Contracts trade in exchange-set lot sizes with exchange-set expiry calendars, both revised from time to time by NSE under SEBI rules."],
  ["Margins", "Exchanges and brokers require SPAN plus exposure margin; option sellers face potentially unlimited losses."],
];

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="Derivatives · NFO" title="Futures & options, with the risk in plain sight." sub="NSE's index derivatives reference NIFTY 50, BANK NIFTY and FINNIFTY, and India VIX measures expected volatility. TradingWave charts the real underlyings; option chains need a licensed F&O feed, so we explain them instead of estimating them." />
      <MarketBoard chart={{ defaultId: "BANKNIFTY", title: "Underlying chart", sub: "BANK NIFTY, NIFTY 50, FINNIFTY and India VIX — delayed index data." }} overview={{ only: ["india"], title: "Derivative underlyings & India VIX" }} sessions={{ regions: ["india"], title: "NFO and cash-market sessions" }} news={{ initial: "stocks", limit: 6 }}>
        <Block eyebrow="Education" title="Derivatives basics" sub="General education, not advice.">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {BASICS.map(([t, d]) => <div key={t} className="card-premium p-5"><h3 className="font-semibold">{t}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{d}</p></div>)}
          </div>
          <div className="mt-6 rounded-2xl border border-warn/30 bg-warn/5 p-5 text-sm leading-relaxed text-muted">
            <strong className="text-fg">Risk disclosure.</strong> SEBI&apos;s studies of individual traders in equity F&O have found that a large majority incurred net losses. Derivatives are leveraged; losses can exceed the margin deposited. <Link href="/learn/options-basics" className="text-accent underline">Read options basics</Link> · <Link href="/legal/risk-disclosure" className="text-accent underline">Risk disclosure</Link>
          </div>
        </Block>
      </MarketBoard>
    </PageShell>
  );
}
