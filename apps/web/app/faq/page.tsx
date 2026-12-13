import type { Metadata } from "next";
import { PageHero, PageShell, Block } from "@/components/site/PageShell";

export const metadata: Metadata = { title: "FAQs", description: "Answers about TradingWave market data, the algo platform, live trading and accounts.", alternates: { canonical: "/faq/" } };

const FAQ = [
  ["Is the market data live?", "Each value is labelled. Crypto streams LIVE from Coinbase (Kraken fallback). NIFTY 50, SENSEX, sector indices, all NIFTY 50 stocks, global indices, commodity futures and FX are real but DELAYED (typically ~15 minutes at the source), refreshed every 5–10 minutes during Indian market hours. Outside trading hours they show MARKET CLOSED with the last close. See Data sources & status for every provider."],
  ["Where does the data come from?", "A scheduled job fetches each instrument through a failover chain — Yahoo Finance, then CNBC, Moneycontrol, Stooq and NSE's public pages — and publishes snapshots that this site reads. These public endpoints are unofficial, so if all of them fail the last real value is kept and marked STALE."],
  ["Why do some prices show “—”?", "Because every source in the chain is unreachable right now and there is no earlier value to fall back on. We would rather show nothing than an invented number."],
  ["Can I trade live through TradingWave?", "Not yet. Live order placement is locked for every plan until the SEBI retail algo framework review, exchange approval and broker empanelment are complete, and it will be subject to eligibility. Broker accounts link read-only today."],
  ["Does TradingWave give tips or recommendations?", "No. We provide data, tools and education. WaveAI refuses requests for buy/sell advice or promised returns."],
  ["Are backtest results a guarantee?", "No. Backtests and paper trading are simulations. They help you test rules, including costs, but past or simulated performance does not guarantee future results."],
  ["Is my account secure?", "Accounts support TOTP two-factor authentication; broker credentials are encrypted; sensitive actions are recorded in a hash-chained audit log."],
  ["What does it cost?", "There is a free plan with no card and no time limit. Pro, Elite and Institutional add capacity; online payment is not enabled yet, so paid plans are arranged with our billing team. See Pricing for limits and GST details."],
];

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="FAQs" title="Frequently asked questions." />
      <Block title="Answers">
        <div className="divide-y divide-line/60 rounded-2xl border border-line/60">
          {FAQ.map(([q, a]) => <details key={q} className="group p-5 open:bg-surface/50"><summary className="cursor-pointer list-none font-medium marker:hidden">{q}<span className="float-right text-accent transition group-open:rotate-45">+</span></summary><p className="mt-3 text-sm leading-relaxed text-muted">{a}</p></details>)}
        </div>
      </Block>
    </PageShell>
  );
}
