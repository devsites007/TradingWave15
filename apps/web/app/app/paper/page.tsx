"use client";
import { PageHeader } from "@/components/ui";
import { PaperLab } from "@/components/lab/PaperLab";

export default function PaperPage() {
  return (
    <>
      <PageHeader eyebrow="Simulation" title="Paper trading" subtitle="Practise with virtual money at real, delayed market prices. Orders fill only while the market is open, with Indian charges — and never reach a broker." />
      <PaperLab />
    </>
  );
}
