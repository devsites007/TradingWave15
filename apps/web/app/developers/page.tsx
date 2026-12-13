import type { Metadata } from "next";
import { PageHero, PageShell, Block } from "@/components/site/PageShell";
import { API_URL } from "@/lib/api";

export const metadata: Metadata = { title: "Developer Documentation", description: "TradingWave's public market-data files (snapshot, candles, news, calendar, pipeline status) and the authenticated platform API (OpenAPI).", alternates: { canonical: "/developers/" } };

const RAW = "https://raw.githubusercontent.com/devsites007/TradingWave15/data/v1";
const CDN = "https://cdn.jsdelivr.net/gh/devsites007/TradingWave15@data/v1";
const FILES = [
  ["snapshot.json", "Latest quote for every instrument with source, fetched_at, market session and status (live, delayed, market_closed, stale)"],
  ["catalog.json", "Instruments, their exchange, currency and ordered source chain"],
  ["bars/NIFTY50_1d.json", "OHLCV candles for one instrument and timeframe — name pattern bars/<ID>_<tf>.json, with provider and source_url"],
  ["news.json", "Attributed headlines (title, link, publisher, time) from publisher RSS feeds"],
  ["calendar.json", "Economic events with previous, forecast and actual values and the source they came from"],
  ["status.json", "The last pipeline run: per-provider successes, failures and timing"],
];

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="Developers" title="Developer documentation." sub="Market data is published as plain JSON files by a scheduled GitHub Actions pipeline — no key, no sign-up. The platform API (strategies, broker linking, billing) uses bearer tokens and is described by its OpenAPI reference." >
        <a href={`${API_URL}/docs`} className="btn-primary h-11 px-5" target="_blank" rel="noopener noreferrer">Open the platform API reference</a>
      </PageHero>
      <Block title="Market data files (public)" sub="Read them from GitHub or the jsDelivr mirror. Every value carries its provider, fetch time, market time and status.">
        <ul className="mb-4 space-y-1 text-xs text-muted">
          <li>GitHub: <code className="num break-all text-fg">{RAW}/</code></li>
          <li>jsDelivr: <code className="num break-all text-fg">{CDN}/</code></li>
        </ul>
        <div className="card-premium overflow-x-auto p-2">
          <table className="table-tw"><thead><tr><th>File</th><th>Contents</th></tr></thead>
            <tbody>{FILES.map(([f, d]) => <tr key={f}><td className="num whitespace-normal text-xs"><a className="text-accent hover:underline" href={`${RAW}/${f}`} target="_blank" rel="noopener noreferrer">{f}</a></td><td className="whitespace-normal text-muted">{d}</td></tr>)}</tbody></table>
        </div>
      </Block>
    </PageShell>
  );
}
