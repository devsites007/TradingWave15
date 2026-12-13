import type { Metadata } from "next";
import { PageHero, PageShell, Block } from "@/components/site/PageShell";
import { DataSourcesStatus } from "@/components/market/DataSources";

export const metadata: Metadata = { title: "Data sources & status", description: "Every TradingWave data provider, its failover chain, refresh cadence, licence caveats and live health.", alternates: { canonical: "/data-sources/" } };

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="Transparency" title="Data sources & status." sub="Where every number on TradingWave comes from, what happens when a source fails, how fresh it is right now — and what we cannot show for free." />
      <Block title="Live health"><DataSourcesStatus /></Block>
      <Block title="What the labels mean">
        <div className="grid gap-3 text-sm text-muted md:grid-cols-2 lg:grid-cols-3" data-stagger>
          {[["LIVE", "Streamed tick by tick from the named exchange (crypto only)."], ["DELAYED", "Real exchange data published with a delay by the source (typically ~15 minutes for NSE/BSE and global indices), refreshed every 5–10 minutes in session."],
            ["MARKET CLOSED", "The exchange is closed (after hours, weekend or holiday); the last real value is shown."], ["STALE", "Every source in the chain failed on the last refresh, or the value is more than 45 minutes old while the market is open. The last real value is kept."],
            ["DAILY REFERENCE", "Official once-a-day rate (ECB via Frankfurter) used only when the delayed FX snapshot is unreachable."], ["OFFLINE", "No source answered and there is no earlier value. Nothing is shown."]].map(([k, v]) => (
            <div key={k} className="card-premium p-4"><strong className="text-fg">{k}</strong><p className="mt-1">{v}</p></div>
          ))}
        </div>
      </Block>
      <Block title="Honest limits">
        <ul className="grid gap-3 text-sm leading-relaxed text-muted md:grid-cols-2">
          <li className="card-premium p-4"><strong className="text-fg">Unofficial endpoints.</strong> Yahoo Finance, CNBC, Moneycontrol, Stooq and NSE&apos;s website JSON are public but undocumented, carry no licence for redistribution and may change or block access at any time. TradingWave attributes every value and uses them for educational display only.</li>
          <li className="card-premium p-4"><strong className="text-fg">Not available for free.</strong> Tick-level real-time NSE/BSE quotes, MCX contract prices, option chains, open interest and Greeks require a licensed exchange data vendor, so they are not shown.</li>
          <li className="card-premium p-4"><strong className="text-fg">Commodities are global futures.</strong> Gold, silver, crude oil, natural gas and copper are COMEX / NYMEX / ICE front-month futures in USD — not MCX prices in INR.</li>
          <li className="card-premium p-4"><strong className="text-fg">Calendar coverage.</strong> The free Forex Factory export covers G10 currencies and China for the current week, with forecast and previous values; Indian releases are not included.</li>
        </ul>
      </Block>
    </PageShell>
  );
}
