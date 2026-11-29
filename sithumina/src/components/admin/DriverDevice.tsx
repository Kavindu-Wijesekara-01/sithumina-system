"use client";

/**
 * Riders and outside owners sign in with their ID alone, on one device. This
 * shows which kind of device holds the ID and frees it for a new one.
 */
import { useEffect, useState } from "react";
import { getDriverDeviceAction, resetDriverDeviceAction } from "@/actions/accounts";
import type { DriverDevice as Device } from "@/lib/auth/driver-login";

const NAMES = { android: "an Android phone", ios: "an iPhone", web: "a web browser" } as const;
const when = (ts?: number) =>
  ts ? new Date(ts).toLocaleString("en-GB", { timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short" }) : "-";

export default function DriverDevice({ driverId }: { driverId: string }) {
  const [device, setDevice] = useState<Device | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: "", ok: false });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    getDriverDeviceAction(driverId)
      .then((res) => {
        if (!current) return;
        if (res.success) setDevice(res.data);
        else setMessage({ ok: false, text: res.error });
      })
      .catch(() => current && setMessage({ ok: false, text: "Could not load the sign-in device." }));
    return () => {
      current = false;
    };
  }, [driverId, reload]);

  const reset = async () => {
    if (!window.confirm(`Reset the sign-in device for ${driverId}? That device will be signed out.`)) return;
    setBusy(true);
    setMessage({ ok: false, text: "" });
    try {
      const res = await resetDriverDeviceAction(driverId);
      setMessage(
        res.success
          ? { ok: true, text: `Reset. The next device to sign in with ${driverId} will keep it.` }
          : { ok: false, text: res.error }
      );
      setReload((n) => n + 1);
    } catch {
      setMessage({ ok: false, text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Sign-in device" className="rounded-xl border border-gray-200 bg-white p-4 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Sign-in device for {driverId}</h3>
          <p className="mt-1 text-sm text-gray-600">
            {!device
              ? "Checking..."
              : device.locked
                ? `Locked to ${NAMES[device.platform || "web"]} since ${when(device.boundAt)}. Last signed in ${when(device.lastUsedAt)}.`
                : "No device yet. The first phone or browser to sign in with this ID keeps it."}
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          disabled={busy || !device?.locked}
          className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 disabled:opacity-50 cursor-pointer"
        >
          Reset device
        </button>
      </div>
      {message.text && (
        <p role="status" className={`text-sm ${message.ok ? "text-emerald-700" : "text-red-700"}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}
