import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing",
  description: "TradingWave plans for Indian algorithmic traders: Free, Pro, Elite and Institutional. Prices in INR plus 18% GST. The Free plan needs no card; paid plans are arranged with the billing team.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
