"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/marketing/SiteChrome";
import { Hero } from "@/components/home/Hero";
import { SectionHead } from "@/components/home/Kinetic";
import { FinalCta, Insights, PlatformIntro, Section, WhyTradingWave } from "@/components/home/Sections";
import { MarketTicker, TickerLegend } from "@/components/market/Ticker";
import { MarketsInMotion } from "@/components/market/MarketsInMotion";
import { GlobalOverview } from "@/components/market/Overview";
import { MoversScanner } from "@/components/market/Movers";
import { NewsGrid } from "@/components/market/News";
import { EconomicCalendar } from "@/components/market/EconomicCalendar";
import { ConnectionNotice } from "@/components/market/Status";
import { Lazy } from "@/components/site/Lazy";
import { RouteFade } from "@/components/motion/RouteFade";

export function HomePage() {
  const [chartId, setChartId] = useState<string | undefined>(undefined);
  const [chartKey, setChartKey] = useState(0);
  const openChart = (id: string) => {
    setChartId(id); setChartKey((k) => k + 1);
    document.getElementById("markets-in-motion")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <>
      <SiteHeader />
      <main id="main"><RouteFade>
        <Hero />
        <MarketTicker />
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-8"><TickerLegend /><ConnectionNotice className="!py-1.5" /></div>

        <Section id="markets-in-motion">
          <SectionHead eyebrow="Live trading chart" title="Markets in Motion."
            sub="NIFTY 50, SENSEX, global indices, futures, FX, crypto and every NIFTY 50 stock — real candles from named sources, with volume, EMA, SMA, VWAP, Bollinger Bands, Supertrend, RSI and MACD." />
          <div className="mt-10"><MarketsInMotion key={chartKey} defaultId={chartId} /></div>
        </Section>

        <Section id="overview">
          <SectionHead eyebrow="Global market overview" title="Every major market, one glance."
            sub="Index, forex and crypto cards with exchange sessions in local time. Tap an instrument to open it in the chart."
            action={<Link href="/markets" className="btn-ghost h-10 shrink-0">Markets dashboard <ArrowRight size={14} /></Link>} />
          <div className="mt-10"><Lazy minHeight={900}><GlobalOverview onPick={openChart} /></Lazy></div>
        </Section>

        <Section id="movers">
          <SectionHead eyebrow="Top gainers & losers" title="Scan what is moving." sub="Gainers, losers, most active and most volatile across the NIFTY 50 constituents, computed from real delayed quotes; crypto movers from live exchange data. Select a symbol to chart it." />
          <div className="mt-10"><Lazy minHeight={520}><MoversScanner onPick={openChart} /></Lazy></div>
        </Section>

        <Section id="news">
          <SectionHead eyebrow="Market news" title="Stay Ahead of the Markets." sub="Headlines from Economic Times, Mint, Business Standard, BusinessLine and Google News, deduplicated, attributed and linked to the original — never republished."
            action={<Link href="/news" className="btn-ghost h-10 shrink-0">All market news <ArrowRight size={14} /></Link>} />
          <div className="mt-10"><Lazy minHeight={600}><NewsGrid limit={6} /></Lazy></div>
        </Section>

        <Section id="calendar">
          <SectionHead eyebrow="Economic calendar" title="The events that move markets." sub="Central-bank decisions, inflation, GDP, jobs and PMI releases with previous, forecast and actual values. Times in IST by default."
            action={<Link href="/calendar" className="btn-ghost h-10 shrink-0">Full calendar <ArrowRight size={14} /></Link>} />
          <div className="mt-10"><Lazy minHeight={420}><EconomicCalendar compact /></Lazy></div>
        </Section>

        <Lazy minHeight={700}><Insights /></Lazy>
        <PlatformIntro />
        <WhyTradingWave />
        <FinalCta />
      </RouteFade></main>
      <SiteFooter />
    </>
  );
}
