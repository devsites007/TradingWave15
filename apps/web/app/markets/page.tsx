import type { Metadata } from "next";
import { PageHero, PageShell } from "@/components/site/PageShell";
import { MarketBoard } from "@/components/market/Board";

export const metadata: Metadata = { title: "Markets", description: "Global market dashboard: Indian, US, European and Asian indices, forex and crypto with exchange sessions, movers, news and the economic calendar. Every value shows its source, status and time.", alternates: { canonical: "/markets/" } };

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="Markets" title="The global market dashboard." sub="NIFTY 50, SENSEX, sector indices, global indices, commodity futures, forex and crypto with exchange sessions in local time. Every value is real and labelled LIVE, DELAYED, MARKET CLOSED or STALE — nothing is simulated." />
      <MarketBoard ticker chart={{ defaultId: "NIFTY50", title: "Markets in Motion" }} overview={{ title: "Global market overview" }} movers={{}} sessions={{ title: "Exchange sessions now" }} news={{ limit: 6, title: "Latest headlines" }} calendar />
    </PageShell>
  );
}
