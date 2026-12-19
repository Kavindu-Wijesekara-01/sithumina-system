"use client";

/** The office opens or closes each live lorry to further loads. */
import { useState } from "react";
import { setVehicleSpaceAction } from "@/actions/fleet";
import { useLiveLorries } from "@/hooks/useLiveLorries";

export default function CargoSpaceControl() {
  const { lorries, loading } = useLiveLorries({ pollingIntervalMs: 45000 });
  // What was just saved, until the live list catches up
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const toggle = async (plate: string, open: boolean) => {
    setBusy(plate);
    setError("");
    try {
      const res = await setVehicleSpaceAction(plate, open);
      if (res.success) {
        setSaved((s) => ({ ...s, [plate]: open }));
        // After this the list shows the saved value, or a later change by the driver
        setTimeout(
          () => setSaved((s) => Object.fromEntries(Object.entries(s).filter(([key]) => key !== plate))),
          15000
        );
      } else {
        setError(res.error || "Cargo space could not be saved.");
      }
    } catch {
      setError("Cargo space could not be saved. Check your connection.");
    } finally {
      setBusy("");
    }
  };

  return (
    <section aria-label="Cargo space" className="flex flex-col gap-2">
      <h2 className="text-sm sm:text-base font-bold text-gray-900">Cargo Space on Live Lorries</h2>
      <p className="m-0 text-xs text-gray-500">
        Customers can book a lorry only while it has free space. Drivers can change this from the app.
      </p>
      {error && (
        <p role="alert" className="m-0 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}
      {lorries.length === 0 ? (
        <p className="m-0 rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-500">
          {loading ? "Checking live lorries..." : "No lorry is broadcasting now."}
        </p>
      ) : (
        <ul className="m-0 list-none p-0 rounded-lg border border-gray-200 bg-white divide-y divide-gray-100">
          {lorries.map((lorry) => {
            const open = saved[lorry.plate] ?? lorry.hasAvailableSpace !== false;
            return (
              <li key={lorry.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span className="text-sm min-w-0">
                  <span className="block font-semibold text-gray-900">
                    {lorry.plate}
                    {lorry.onBookingTrip && <span className="ml-2 text-xs font-normal text-gray-500">On a booking trip</span>}
                  </span>
                  <span className="block text-xs text-gray-500 break-words">
                    {[lorry.route, lorry.spaceNotes].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={open}
                  aria-label={`Cargo space on ${lorry.plate}`}
                  disabled={busy === lorry.plate}
                  onClick={() => toggle(lorry.plate, !open)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50 ${
                    open ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-gray-300 bg-gray-100 text-gray-600"
                  }`}
                >
                  {open ? "Space available" : "Full"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
