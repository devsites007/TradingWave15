import type { Metadata } from "next";
import { PageHero, PageShell, Block } from "@/components/site/PageShell";
import { NewsGrid } from "@/components/market/News";

export const metadata: Metadata = { title: "Market News", description: "Indian and global market headlines from Economic Times, Mint, Business Standard, BusinessLine and Google News — deduplicated, attributed and linked to the original.", alternates: { canonical: "/news/" } };

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="Market news" title="Stay Ahead of the Markets." sub="Headlines from Indian and global business publishers, merged and deduplicated every few minutes. We show the headline, publisher and time, and link to the original — articles are never republished." />
      <Block title="Latest headlines" sub="Filters: India, Global, Stocks, Commodities, Forex, Crypto, Economy, Corporate. Categories are assigned from each headline's words.">
        <NewsGrid limit={60} />
      </Block>
      <Block title="Sources and terms" sub="Public RSS feeds, read server-side by the data pipeline.">
        <ul className="grid gap-3 text-sm text-muted md:grid-cols-2">
          <li className="card-premium p-4"><strong className="text-fg">Economic Times · Mint · Business Standard · BusinessLine</strong> — publishers&apos; own market and economy RSS feeds.</li>
          <li className="card-premium p-4"><strong className="text-fg">Google News</strong> — topic searches for Indian markets, global markets, commodities, crypto and forex; also carries Moneycontrol stories, whose own RSS feeds stopped updating in 2024.</li>
          <li className="card-premium p-4"><strong className="text-fg">How we use them</strong> — headline, publisher, time and a link only. Full articles stay on the publisher&apos;s site.</li>
          <li className="card-premium p-4"><strong className="text-fg">Deduplication</strong> — the same story from several feeds appears once (matched by link and normalised headline).</li>
        </ul>
      </Block>
    </PageShell>
  );
}
