"use client";

/** TEMPORARY: data resets for live testing. See lib/test-reset.ts. */
import { useState } from "react";
import { deleteAllBookingsAction, resetAllFinanceAction } from "@/actions/test-reset";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

const RESETS = {
  bookings: {
    button: "Delete All Bookings & Dispatches",
    description:
      "Deletes every booking, dispatch, live trip, payment slip and complaint, takes all vehicles off trips, and restarts booking numbers at ST-BK-10001. Riders, outside employees, lorries, customer accounts and owner wallets are kept.",
    first: "Delete ALL bookings, dispatches, live trips, payment slips and complaints?",
    second: "This cannot be undone and no backup is made. Press OK to delete all bookings now.",
    run: async () => {
      const res = await deleteAllBookingsAction();
      if (!res.success) return res;
      const d = res.data;
      return {
        success: true as const,
        message: `All bookings deleted: ${count(d.bookings, "booking")}, ${count(d.dispatches, "dispatch record")}, ${count(d.paymentSlips, "payment slip")} and ${count(d.complaints, "complaint")} removed. The next booking is ST-BK-10001.`,
      };
    },
  },
  finance: {
    button: "Reset All Finance & Revenue",
    description:
      "Sets Revenue and every owner wallet to Rs. 0: deletes wallet and commission history, refunds, top-up slips and payment slips, and clears prices and payments on existing bookings. Bookings, riders, outside employees and lorries are kept.",
    first: "Reset ALL finance and revenue? Every owner wallet becomes Rs. 0 and every booking loses its price and payment records.",
    second: "This cannot be undone and no backup is made. Press OK to reset all finance now.",
    run: async () => {
      const res = await resetAllFinanceAction();
      if (!res.success) return res;
      const d = res.data;
      return {
        success: true as const,
        message: `Finance reset to Rs. 0: ${count(d.walletEntries, "wallet record")} removed, ${count(d.owners, "owner wallet")} zeroed and ${count(d.bookings, "booking")} cleared of prices and payments.`,
      };
    },
  },
};

type Kind = keyof typeof RESETS;

export default function DataReset({ showToast }: { showToast: (msg: string, type?: "success" | "error") => void }) {
  const [running, setRunning] = useState<Kind | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const start = async (kind: Kind) => {
    const reset = RESETS[kind];
    if (!window.confirm(reset.first) || !window.confirm(reset.second)) return;
    setRunning(kind);
    setResult(null);
    const res = await reset.run().catch(() => ({ success: false as const, error: "Connection lost. Run the reset again to complete it." }));
    setRunning(null);
    setResult({ ok: res.success, text: res.success ? res.message : res.error });
    showToast(res.success ? "Reset completed." : res.error, res.success ? "success" : "error");
  };

  return (
    <section aria-label="Testing and data reset" className="p-6 rounded-xl bg-white border border-red-200 flex flex-col gap-4">
      <div className="border-b border-[#E5E7EB] pb-4">
        <h2 className="text-base font-semibold text-[#111827]">Testing &amp; Data Reset</h2>
        <p className="text-xs text-[#4B5563] mt-0.5">
          Temporary tools for testing. They permanently delete live data.
        </p>
      </div>
      {(Object.keys(RESETS) as Kind[]).map((kind) => (
        <div key={kind} className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#4B5563] max-w-2xl">{RESETS[kind].description}</p>
          <button
            type="button"
            disabled={running !== null}
            onClick={() => start(kind)}
            className="rounded-xl border border-red-300 bg-white px-4 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
          >
            {running === kind ? "Working..." : RESETS[kind].button}
          </button>
        </div>
      ))}
      {result && (
        <div
          role={result.ok ? "status" : "alert"}
          className={`rounded-xl border p-3 text-sm flex flex-wrap items-center justify-between gap-3 ${
            result.ok ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-red-300 bg-red-50 text-red-800"
          }`}
        >
          <span>{result.text}</span>
          <button type="button" onClick={() => window.location.reload()} className="text-xs font-semibold underline cursor-pointer">
            Reload dashboard
          </button>
        </div>
      )}
    </section>
  );
}
