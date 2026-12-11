import type { Metadata } from "next";
import { PageHero, PageShell, Block } from "@/components/site/PageShell";
import { MarketBoard } from "@/components/market/Board";

export const metadata: Metadata = { title: "Commodities", description: "Gold, silver, WTI and Brent crude, natural gas and copper front-month futures with charts, plus MCX session hours, commodity news and education.", alternates: { canonical: "/commodities/" } };

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="Commodities · global futures" title="Gold, silver and energy — the global benchmarks." sub="COMEX gold, silver and copper, NYMEX WTI crude and natural gas, and ICE Brent: front-month futures in USD, delayed. These are the international benchmarks MCX contracts track; they are not MCX prices." />
      <MarketBoard chart={{ defaultId: "GOLD", title: "Commodity chart" }} overview={{ only: ["commodity", "fx"], title: "Global futures and the rupee" }} sessions={{ regions: ["india", "commodity"], title: "MCX and global commodity sessions" }} news={{ initial: "commodities", limit: 6, title: "Commodity news" }}>
        <Block eyebrow="How MCX works" title="Commodity futures basics" sub="General education, not advice.">
          <div className="grid gap-4 md:grid-cols-3">
            {[["Session", "09:00 IST to 23:30 IST while the US observes daylight-saving time, and to 23:55 IST otherwise. MCX publishes its own holiday calendar, often with evening-only sessions."],
              ["Contracts", "Each commodity has exchange-defined lot sizes, tick sizes and expiry months; mini and micro variants exist for some metals."],
              ["Drivers", "International benchmark prices, the USD/INR exchange rate and import duties all feed into MCX prices."]].map(([t, d]) => <div key={t} className="card-premium p-5"><h3 className="font-semibold">{t}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{d}</p></div>)}
          </div>
        </Block>
      </MarketBoard>
    </PageShell>
  );
}
