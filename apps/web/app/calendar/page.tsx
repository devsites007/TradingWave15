import type { Metadata } from "next";
import { PageHero, PageShell, Block } from "@/components/site/PageShell";
import { EconomicCalendar } from "@/components/market/EconomicCalendar";

export const metadata: Metadata = { title: "Economic Calendar", description: "This week's central-bank decisions, inflation, GDP, PMI and jobs releases with forecast and previous values, filtered by country and importance, in IST or your time zone.", alternates: { canonical: "/calendar/" } };

export default function Page() {
  return (
    <PageShell>
      <PageHero eyebrow="Economic calendar" title="The events that move markets." sub="This week's rate decisions, inflation, growth and jobs releases from the Forex Factory calendar, with forecast and previous values. Times default to IST; switch to UTC, New York, London, Tokyo, Singapore or your own time zone." />
      <Block title="Upcoming and recent events"><EconomicCalendar /></Block>
    </PageShell>
  );
}
