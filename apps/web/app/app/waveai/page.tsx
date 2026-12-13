"use client";
import { PageHeader } from "@/components/ui";
import { FreeWaveAI } from "@/components/waveai/FreeWaveAI";

export default function WaveAIPage() {
  return (
    <>
      <PageHeader eyebrow="AI" title="WaveAI" subtitle="An educational market assistant that works without any API key: it answers through a chain of free models, uses TradingWave's real delayed market snapshot for context, and names the model that replied." />
      <FreeWaveAI />
    </>
  );
}
