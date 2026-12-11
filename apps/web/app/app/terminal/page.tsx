"use client";
import { PageHeader } from "@/components/ui";
import { MarketsInMotion } from "@/components/market/MarketsInMotion";
import { ConnectionNotice } from "@/components/market/Status";

/* The terminal charts real data only: delayed indices, NIFTY 50 stocks, futures and FX from the data pipeline, and live
   crypto streamed from Coinbase (Kraken fallback). */
export default function TerminalPage() {
  return (
    <>
      <PageHeader eyebrow="Markets" title="Terminal" subtitle="Charts, indicators and watchlist on real data. Every price shows its provider, exchange, update time and status (LIVE for streamed crypto, DELAYED or MARKET CLOSED otherwise)." />
      <ConnectionNotice className="mb-3" />
      <MarketsInMotion height={520} />
    </>
  );
}
