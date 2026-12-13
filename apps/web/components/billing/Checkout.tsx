"use client";
import { useEffect, useState } from "react";
import { api, errMsg, type Checkout } from "@/lib/api";
import { ErrorBox, Modal } from "@/components/ui";

type Result = { ok: true } | { ok: false; message: string };

interface RazorpayOptions {
  key: string; order_id: string; amount: number; currency: string; name: string; description: string;
  prefill: Record<string, string>; theme: { color: string }; recurring?: boolean;
  handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void;
  modal: { ondismiss: () => void };
}
declare global {
  interface Window { Razorpay?: new (o: RazorpayOptions) => { open: () => void; on: (ev: string, fn: (r: { error: { description: string } }) => void) => void } }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load Razorpay Checkout. Check your connection and try again."));
    document.body.appendChild(s);
  });
}

async function confirm(c: Checkout, r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }): Promise<Result> {
  const out = await api.billing.confirm({ invoice_id: c.invoice_id, ...r });
  return out.status === "paid" ? { ok: true } : { ok: false, message: out.message ?? "Payment is processing." };
}

/** True only when the API is connected to a real payment provider (Razorpay test or live keys). */
export const paymentsLive = (p: { name: string; mode: string } | null | undefined) => !!p && p.name === "razorpay" && p.mode !== "mock";

/** Opens Razorpay Checkout. There is no simulated checkout: without a real provider it says so and takes no payment. */
export function CheckoutDialog({ checkout, onClose, onDone }: { checkout: Checkout | null; onClose: () => void; onDone: (r: Result) => void }) {
  const [err, setErr] = useState<string | null>(null);
  const live = !!checkout && checkout.provider === "razorpay" && checkout.mode !== "mock" && !!checkout.key_id;

  useEffect(() => {
    if (!checkout || !live) return;
    let cancelled = false;
    (async () => {
      try {
        await loadRazorpay();
        if (cancelled || !window.Razorpay || !checkout.key_id) return;
        const rzp = new window.Razorpay({
          key: checkout.key_id, order_id: checkout.order_id, amount: checkout.amount_minor, currency: checkout.currency,
          name: checkout.name, description: checkout.description, prefill: checkout.prefill, theme: { color: "#0d9488" },
          handler: async (r) => { try { onDone(await confirm(checkout, r)); } catch (e) { onDone({ ok: false, message: errMsg(e) }); } },
          modal: { ondismiss: onClose },
        });
        rzp.on("payment.failed", (r) => onDone({ ok: false, message: r.error.description }));
        rzp.open();
      } catch (e) { setErr(errMsg(e)); }
    })();
    return () => { cancelled = true; };
  }, [checkout, live, onClose, onDone]);

  if (!checkout) return null;
  if (!live) {
    return (
      <Modal open title="Online payment unavailable" onClose={onClose}>
        <p className="text-sm text-muted">The TradingWave server is not connected to a payment provider, so no payment can be taken here and nothing has been charged.</p>
        <p className="mt-3 text-sm text-muted">To arrange a paid plan, write to <a className="text-accent hover:underline" href="mailto:billing@tradingwave.in?subject=TradingWave%20plan">billing@tradingwave.in</a> or call <a className="num text-accent hover:underline" href="tel:+919019088160">+91 90190 88160</a>.</p>
      </Modal>
    );
  }
  return err ? <Modal open title="Checkout" onClose={onClose}><ErrorBox message={err} /></Modal> : null;
}
