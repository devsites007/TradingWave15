import type { Metadata } from "next";
import { PageHero, PageShell } from "@/components/site/PageShell";
import { MarketBoard } from "@/components/market/Board";

export const metadata: Metadata = { title: "Forex", description: "USD/INR, EUR/INR, GBP/INR, EUR/USD, GBP/USD, USD/JPY and more — delayed interbank rates with intraday charts and FX session status.", alternates: { canonical: "/forex/" } };

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="Forex · 24×5" title="Currencies, from the rupee out." sub="Delayed indicative interbank rates (Yahoo Finance, CNBC fallback) with 5-minute to weekly charts; if the snapshot is unreachable your browser falls back to the ECB reference rate. Indicative, not tradable quotes. In India, residents may trade currency derivatives only on recognised exchanges in permitted pairs." />
      <MarketBoard chart={{ defaultId: "USDINR", title: "FX chart" }} overview={{ only: ["fx"], title: "Major pairs" }} sessions={{ regions: ["fx"], title: "FX session" }} news={{ initial: "forex", limit: 6, title: "Forex & central-bank news" }} />
    </PageShell>
  );
}
