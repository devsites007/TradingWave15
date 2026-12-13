import catalogue from "./plans.json";
import type { Currency, Feature, Interval, PlanInfo } from "./api";

/** Published plan catalogue (prices in minor units, excluding GST). Kept identical to the API by a backend test. */
export const PLANS = catalogue.plans as PlanInfo[];
/* Server-side backtests and paper deployments are not offered on the site (the browser labs run on real data and are unlimited),
   and WaveAI chat runs on free models, so only the limits that gate features people actually use here are shown. */
export const FEATURE_LABELS = { ...(catalogue.features as Record<Feature, string>), ai_requests_per_day: "AI strategy drafts per day" } as Record<Feature, string>;
export const GST_RATE = catalogue.gst_rate_pct / 100;
export const FEATURE_ORDER: Feature[] = ["strategies", "ai_requests_per_day", "broker_accounts"];

/** Online checkout is shown only when the deployment is built with NEXT_PUBLIC_ONLINE_CHECKOUT=1 (i.e. the API has real Razorpay keys).
    Until then paid plans are arranged with the billing team and no checkout is offered. */
export const ONLINE_CHECKOUT = process.env.NEXT_PUBLIC_ONLINE_CHECKOUT === "1";
export const BILLING_MAILTO = (plan: string) => `mailto:billing@tradingwave.in?subject=${encodeURIComponent(`TradingWave ${plan} plan`)}`;

export const planName = (code: string | null | undefined) => PLANS.find((p) => p.code === code)?.name ?? code ?? "—";

export function money(minor: number | null | undefined, currency: Currency | string = "INR", digits?: number) {
  if (minor === null || minor === undefined || Number.isNaN(minor)) return "—";
  const v = minor / 100;
  const d = digits ?? (Number.isInteger(v) ? 0 : 2);
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency", currency, minimumFractionDigits: d, maximumFractionDigits: d,
  }).format(v);
}

export function price(plan: PlanInfo, interval: Interval, currency: Currency) {
  return plan.prices[currency]?.[interval] ?? 0;
}

/** Monthly-equivalent price for a yearly plan, rounded to the rupee/dollar. */
export const perMonth = (yearMinor: number) => Math.round(yearMinor / 12 / 100) * 100;

export const withGst = (minor: number) => Math.round(minor * (1 + GST_RATE));

export const limitText = (v: number | null | undefined) => (v === null || v === undefined ? "Unlimited" : v.toLocaleString("en-IN"));

export const intervalLabel = (i: Interval) => (i === "month" ? "Monthly" : "Yearly");
