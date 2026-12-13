"use client";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { Loading, PageHeader } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { BacktestLab } from "@/components/lab/BacktestLab";

function Lab() {
  const { status } = useAuth();
  const strategies = useAsync(() => (status === "authed" ? api.strategies.list() : Promise.resolve([])), [status]);
  return (
    <>
      <PageHeader eyebrow="Research" title="Backtest" subtitle="Test rules on real historical market data in your browser — NIFTY 50, SENSEX, every NIFTY 50 stock, global indices, futures, FX and crypto — with Indian charges and slippage. Past performance does not indicate future results." />
      <BacktestLab key={strategies.data?.length ?? 0} strategies={(strategies.data ?? []).map((s) => ({ id: s.id, name: s.name, dsl: s.dsl }))} />
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading />}><Lab /></Suspense>;
}
