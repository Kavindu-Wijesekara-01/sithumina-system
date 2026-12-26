"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { deleteFuelRecordAction, getFuelRecordsAction, saveFuelRecordAction } from "@/actions/fuel";
import BarChart from "@/components/admin/BarChart";
import { fuelCost, fuelDoubt, fuelHistory, fuelProblem, plateKey, type FuelInterval, type FuelRecord, type FuelStatus } from "@/lib/fuel";
import { todayYmd } from "@/lib/ledger";
import type { Admin } from "../state/useAdminDashboard";

const PRINT_CSS = `
.fuel-print { display: none; }
@media print {
  @page { size: A4 landscape; margin: 10mm; }
  body > *:not(.fuel-print) { display: none !important; }
  html, body { background: #fff !important; }
  .fuel-print { display: block; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .fuel-print table { font-size: 9px; }
  .fuel-print th, .fuel-print td { padding: 4px; }
}
`;

const STATUS: Record<FuelStatus, { label: string; color: string; badge: string; box: string }> = {
  first: { label: "First", color: "#2563EB", badge: "bg-gray-100 text-gray-800", box: "bg-gray-50 border-gray-300" },
  normal: { label: "Normal", color: "#2563EB", badge: "bg-blue-100 text-blue-900", box: "bg-gray-50 border-gray-300" },
  better: { label: "Better", color: "#059669", badge: "bg-emerald-100 text-emerald-900", box: "bg-emerald-50 border-emerald-400" },
  price: { label: "Fuel price went up", color: "#D97706", badge: "bg-amber-100 text-amber-900", box: "bg-amber-50 border-amber-400" },
  more: { label: "Used more fuel", color: "#DC2626", badge: "bg-red-600 text-white", box: "bg-red-50 border-red-400" },
};
const LEGEND = (["normal", "better", "price", "more"] as const).map((s) => ({ label: STATUS[s].label, color: STATUS[s].color }));

const METRICS = {
  kmPerLitre: { label: "KM per Litre", unit: "km/L", decimals: 2 },
  litresPerKm: { label: "Litres per KM", unit: "L/km", decimals: 3 },
  costPerKm: { label: "Cost per KM", unit: "Rs/km", decimals: 2 },
} as const;
type Metric = keyof typeof METRICS;

const num = (n: number, decimals = 2) => n.toLocaleString(undefined, { maximumFractionDigits: decimals });
const signed = (n: number, decimals = 2) => `${n > 0 ? "+" : ""}${num(n, decimals)}`;
const cents = (n: number) => Math.round(n * 100) / 100;
const input =
  "w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:border-gray-900 focus:outline-none";
const cell = "px-2.5 py-2 whitespace-nowrap";
const right = `${cell} text-right tabular-nums`;

function IntervalTable({ rows }: { rows: FuelInterval[] }) {
  return (
    <table data-testid="fuel-intervals" className="w-full border-collapse text-left text-xs text-gray-900">
      <thead className="border-b border-gray-200 bg-gray-50 text-gray-700">
        <tr>
          {["#", "Full Tank to Full Tank", "Meter (KM)"].map((h) => (
            <th key={h} className="px-2.5 py-2 font-semibold">{h}</th>
          ))}
          {["KM Run", "Litres", "Fuel Cost", "Price / Litre", "KM per Litre", "Litres per KM", "Cost per KM", "vs Previous"].map((h) => (
            <th key={h} className="px-2.5 py-2 text-right font-semibold">{h}</th>
          ))}
          <th className="px-2.5 py-2 font-semibold">Result</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {rows.map((r) => (
          <tr key={r.id} data-status={r.status} className={`align-top ${r.status === "more" ? "bg-red-50" : ""}`}>
            <td className={cell}>{r.sequence}</td>
            <td className={cell}>{r.fromDate} &rarr; {r.toDate}</td>
            <td className={`${cell} tabular-nums`}>{num(r.fromMeter, 1)} &rarr; {num(r.toMeter, 1)}</td>
            <td className={right}>{num(r.km, 1)}</td>
            <td className={right}>
              {num(r.litres, 3)}
              {r.fills > 1 && <span className="block text-gray-500">{r.fills} fills</span>}
            </td>
            <td className={right}>Rs. {num(r.cost)}</td>
            <td className={right}>Rs. {num(r.pricePerLitre)}</td>
            <td className={`${right} font-bold`}>{num(r.kmPerLitre)}</td>
            <td className={right}>{num(r.litresPerKm, 3)}</td>
            <td className={`${right} font-bold`}>Rs. {num(r.costPerKm)}</td>
            <td className={right}>
              {r.changePct === null ? (
                "-"
              ) : (
                <>
                  {signed(r.changePct, 1)}% km/L
                  <span className="block text-gray-500">{signed(r.costChange || 0)} Rs/km</span>
                </>
              )}
            </td>
            <td className="min-w-[11rem] px-2.5 py-2">
              <span className={`inline-block rounded px-2 py-0.5 font-bold ${STATUS[r.status].badge}`}>{STATUS[r.status].label}</span>
              {r.status !== "first" && <span className="mt-1 block">{r.reason}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const emptyForm = (plate: string, pricePerLitre = "") => ({
  id: "",
  plate,
  date: todayYmd(),
  meterReading: "",
  litres: "",
  pricePerLitre,
  totalCost: "",
  /** The one the office typed; the other is worked out from it. */
  typed: "price" as "price" | "total",
  fullTank: true,
  station: "",
  notes: "",
});

export default function FuelSection({ admin }: { admin: Admin }) {
  const { activeNav, fleetVehicles, showToast } = admin;
  const [records, setRecords] = useState<FuelRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [chosenPlate, setChosenPlate] = useState("");
  const [metric, setMetric] = useState<Metric>("kmPerLitre");
  const [form, setForm] = useState<ReturnType<typeof emptyForm> | null>(null);
  const [saving, setSaving] = useState(false);
  const [printedAt, setPrintedAt] = useState(0);

  useEffect(() => {
    if (activeNav !== "fuel") return;
    let active = true;
    getFuelRecordsAction()
      .then((res) => {
        if (!active) return;
        if (res.success) setRecords(res.data);
        setLoadError(res.success ? "" : res.error || "Failed to load fuel records.");
      })
      .catch(() => active && setLoadError("Failed to load fuel records."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [activeNav]);

  useEffect(() => {
    if (!printedAt) return;
    const done = () => setPrintedAt(0);
    window.addEventListener("afterprint", done, { once: true });
    const timer = setTimeout(() => window.print(), 60);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [printedAt]);

  const histories = useMemo(() => {
    const plates = new Map<string, string>();
    for (const p of [...fleetVehicles.map((v) => String(v.plate || "")), ...records.map((r) => r.plate)]) {
      const key = plateKey(p);
      if (key && !plates.has(key)) plates.set(key, p.trim().toUpperCase());
    }
    return Array.from(plates.values()).map((plate) => fuelHistory(records, plate));
  }, [fleetVehicles, records]);

  if (activeNav !== "fuel") return null;

  const selected = histories.find((h) => plateKey(h.plate) === plateKey(chosenPlate)) || histories[0];
  const latest = selected?.intervals[selected.intervals.length - 1];
  const previous = selected?.intervals[selected.intervals.length - 2];
  const totals = (selected?.intervals || []).reduce(
    (t, i) => ({ km: t.km + i.km, litres: t.litres + i.litres, cost: t.cost + i.cost }),
    { km: 0, litres: 0, cost: 0 }
  );
  const average: Record<Metric, number> | null = totals.km
    ? { kmPerLitre: totals.km / totals.litres, litresPerKm: totals.litres / totals.km, costPerKm: totals.cost / totals.km }
    : null;
  const chart = (selected?.intervals || []).slice(-12).map((i) => ({
    label: i.toDate,
    subLabel: `${num(i.km, 1)} km`,
    value: i[metric],
    color: STATUS[i.status].color,
  }));

  const openForm = (record?: FuelRecord) => {
    if (record) {
      setForm({
        id: record.id,
        plate: record.plate,
        date: record.date,
        meterReading: String(record.meterReading),
        litres: String(record.litres),
        pricePerLitre: String(record.pricePerLitre),
        totalCost: String(fuelCost(record)),
        typed: fuelCost(record) === cents(record.litres * record.pricePerLitre) ? "price" : "total",
        fullTank: record.fullTank,
        station: record.station || "",
        notes: record.notes || "",
      });
      return;
    }
    // The last price paid is usually still the price
    const last = records.reduce<FuelRecord | null>((a, r) => (!a || r.date > a.date || (r.date === a.date && r.createdAt > a.createdAt) ? r : a), null);
    setForm(emptyForm(selected?.plate || "", last ? String(last.pricePerLitre) : ""));
  };

  const setAmounts = (patch: Partial<ReturnType<typeof emptyForm>>) =>
    setForm((p) => {
      if (!p) return null;
      const next = { ...p, ...patch };
      const litres = Number(next.litres) || 0;
      if (next.typed === "total") {
        const total = Number(next.totalCost) || 0;
        if (litres && total) next.pricePerLitre = String(cents(total / litres));
      } else {
        const total = cents(litres * (Number(next.pricePerLitre) || 0));
        next.totalCost = total ? String(total) : "";
      }
      return next;
    });

  const draft: FuelRecord | null = form && {
    id: form.id || "draft",
    plate: form.plate,
    date: form.date,
    meterReading: Number(form.meterReading) || 0,
    litres: Number(form.litres) || 0,
    pricePerLitre: Number(form.pricePerLitre) || 0,
    totalCost: Number(form.totalCost) || 0,
    fullTank: form.fullTank,
    createdAt: records.find((r) => r.id === form.id)?.createdAt || Number.MAX_SAFE_INTEGER,
    updatedAt: 0,
  };
  const problem = draft && draft.meterReading && draft.date ? fuelProblem(draft, records, todayYmd()) : "";
  const preview =
    draft && !problem && draft.meterReading && draft.litres && draft.totalCost && draft.date
      ? fuelHistory([...records.filter((r) => r.id !== draft.id), draft], draft.plate).intervals.find((i) => i.id === draft.id)
      : undefined;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !draft) return;
    if (problem) {
      showToast(problem, "error");
      return;
    }
    const doubt = fuelDoubt(draft, records);
    if (doubt && !window.confirm(`${doubt} Check the meter reading and litres. Save anyway?`)) return;
    setSaving(true);
    try {
      const res = await saveFuelRecordAction({
        id: form.id || undefined,
        plate: form.plate,
        date: form.date,
        meterReading: draft.meterReading,
        litres: draft.litres,
        totalCost: draft.totalCost || 0,
        fullTank: form.fullTank,
        station: form.station,
        notes: form.notes,
      });
      if (!res.success) {
        showToast(res.error || "Failed to save the fuel record.", "error");
        return;
      }
      setRecords((prev) => [...prev.filter((r) => r.id !== res.data.id), res.data]);
      setChosenPlate(res.data.plate);
      setForm(null);
      showToast("Fuel record saved.", "success");
    } catch {
      showToast("Failed to save the fuel record.", "error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (r: FuelRecord) => {
    if (!window.confirm(`Delete the fuel record of ${r.date} (${r.plate}, ${r.litres} L)? The figures after it will change.`)) return;
    try {
      const res = await deleteFuelRecordAction(r.id);
      if (res.success) {
        setRecords((prev) => prev.filter((x) => x.id !== r.id));
        showToast("Fuel record deleted.", "success");
      } else {
        showToast(res.error || "Failed to delete the fuel record.", "error");
      }
    } catch {
      showToast("Failed to delete the fuel record.", "error");
    }
  };

  const field = (key: "date" | "meterReading" | "litres" | "pricePerLitre" | "totalCost", label: string, type = "number") => (
    <div>
      <label htmlFor={`fuel-${key}`} className="mb-1 block text-xs font-semibold text-gray-700">{label}</label>
      <input
        id={`fuel-${key}`}
        type={type}
        required
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? "any" : undefined}
        value={form?.[key] || ""}
        max={type === "date" ? todayYmd() : undefined}
        onChange={(e) =>
          setAmounts({
            [key]: e.target.value,
            ...(key === "pricePerLitre" ? { typed: "price" as const } : key === "totalCost" ? { typed: "total" as const } : {}),
          })
        }
        className={input}
      />
    </div>
  );

  const figure = (key: Metric, now: FuelInterval, before?: FuelInterval) => (
    <div className="rounded-md border border-gray-300 bg-white p-3">
      <span className="block text-xs font-semibold text-gray-600">{METRICS[key].label}</span>
      <span className="block text-xl font-bold text-gray-900">
        {key === "costPerKm" ? "Rs. " : ""}
        {num(now[key], METRICS[key].decimals)}
        {key === "kmPerLitre" ? " km" : key === "litresPerKm" ? " L" : ""}
      </span>
      {before && (
        <span className="block text-xs text-gray-600">Previous {num(before[key], METRICS[key].decimals)}</span>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-300 bg-white p-4">
        <h2 className="text-base font-bold text-gray-900">Lorries ({histories.length})</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!selected}
            onClick={() => openForm()}
            className="cursor-pointer rounded-md bg-gray-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            + Add Fuel
          </button>
          <button
            type="button"
            disabled={!latest}
            onClick={() => setPrintedAt(Date.now())}
            className="cursor-pointer rounded-md border border-gray-300 bg-white px-3.5 py-2 text-xs font-bold text-gray-900 disabled:opacity-50"
          >
            Print
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-400 bg-red-50 p-3 text-xs font-bold text-red-900">{loadError}</div>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
        {histories.map((h) => {
          const last = h.intervals[h.intervals.length - 1];
          const on = h === selected;
          return (
            <button
              key={h.plate}
              type="button"
              data-plate={h.plate}
              onClick={() => setChosenPlate(h.plate)}
              className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-left text-xs ${
                on
                  ? "border-gray-900 bg-gray-900 text-white"
                  : last?.status === "more"
                    ? "border-red-300 bg-red-50 text-gray-900"
                    : "border-gray-300 bg-white text-gray-900"
              }`}
            >
              <span className="truncate font-mono font-bold">{h.plate}</span>
              <span className="font-semibold">{last ? `${num(last.kmPerLitre)} km per litre` : "-"}</span>
              {last?.status === "more" && (
                <span className="self-start rounded bg-red-600 px-1.5 py-0.5 font-bold text-white">{STATUS.more.label}</span>
              )}
            </button>
          );
        })}
      </div>

      {form && (
        <form onSubmit={save} className="flex flex-col gap-4 rounded-lg border-2 border-gray-900 bg-white p-4 sm:p-5">
          <h3 className="text-sm font-bold text-gray-900">{form.id ? "Edit Fuel" : "Add Fuel"}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="fuel-plate" className="mb-1 block text-xs font-semibold text-gray-700">Lorry</label>
              <select
                id="fuel-plate"
                required
                value={form.plate}
                onChange={(e) => setForm({ ...form, plate: e.target.value })}
                className={input}
              >
                {histories.map((h) => (
                  <option key={h.plate} value={h.plate}>{h.plate}</option>
                ))}
              </select>
            </div>
            {field("date", "Date", "date")}
            {field("meterReading", "Meter Reading (KM)")}
            {field("litres", "Litres")}
            {field("pricePerLitre", "Price per Litre (LKR)")}
            {field("totalCost", "Total Cost (LKR)")}
            <div role="group" aria-label="Tank">
              <span className="mb-1 block text-xs font-semibold text-gray-700">Tank</span>
              <div className="grid grid-cols-2 gap-2">
                {[true, false].map((full) => (
                  <button
                    key={String(full)}
                    type="button"
                    aria-pressed={form.fullTank === full}
                    onClick={() => setForm({ ...form, fullTank: full })}
                    className={`cursor-pointer rounded-md border px-3 py-2 text-xs font-bold ${
                      form.fullTank === full ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-900"
                    }`}
                  >
                    {full ? "Full Tank" : "Not Full"}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="fuel-station" className="mb-1 block text-xs font-semibold text-gray-700">Filling Station</label>
              <input
                id="fuel-station"
                type="text"
                list="fuel-stations"
                value={form.station}
                onChange={(e) => setForm({ ...form, station: e.target.value })}
                className={input}
              />
              <datalist id="fuel-stations">
                {Array.from(new Set(records.map((r) => r.station).filter(Boolean))).sort().map((s) => <option key={s} value={s} />)}
              </datalist>
            </div>
            <div>
              <label htmlFor="fuel-notes" className="mb-1 block text-xs font-semibold text-gray-700">Notes</label>
              <input
                id="fuel-notes"
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className={input}
              />
            </div>
          </div>
          {problem && (
            <div role="alert" className="rounded-md border border-red-400 bg-red-50 p-3 text-xs font-bold text-red-900">{problem}</div>
          )}
          {preview && (
            <div data-testid="fuel-preview" className={`rounded-md border p-3 text-xs font-semibold text-gray-900 ${STATUS[preview.status].box}`}>
              {num(preview.km, 1)} km · {num(preview.litres, 3)} L · {num(preview.kmPerLitre)} km per litre ·{" "}
              {num(preview.litresPerKm, 3)} L per km · Rs. {num(preview.costPerKm)} per km
              <span className="mt-1 block">{preview.reason}</span>
            </div>
          )}
          <div className="flex justify-end gap-2 border-t border-gray-200 pt-3">
            <button
              type="button"
              onClick={() => setForm(null)}
              className="cursor-pointer rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-900"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-md bg-gray-900 px-5 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      )}

      {selected && (
        <>
          {latest && (
            <div data-testid="fuel-latest" className={`flex flex-col gap-3 rounded-lg border-2 p-4 ${STATUS[latest.status].box}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-gray-900">
                <span className="font-mono">{selected.plate}</span>
                <span>{latest.fromDate} &rarr; {latest.toDate}</span>
                <span className={`rounded px-2 py-0.5 text-xs ${STATUS[latest.status].badge}`}>{STATUS[latest.status].label}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {figure("kmPerLitre", latest, previous)}
                {figure("litresPerKm", latest, previous)}
                {figure("costPerKm", latest, previous)}
              </div>
              {previous && (
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-900">
                  <strong>{latest.reason}</strong>
                  <span>Cost per KM: {signed(latest.costChange || 0)} Rs</span>
                  <span>From fuel price: {signed(latest.priceEffect || 0)} Rs</span>
                  <span>From lorry fuel use: {signed(latest.useEffect || 0)} Rs</span>
                </div>
              )}
            </div>
          )}

          {selected.open.fills > 0 && (
            <div className="rounded-lg border border-gray-300 bg-white p-3 text-xs font-semibold text-gray-900">
              Since the last full tank: {num(selected.open.litres, 3)} L · Rs. {num(selected.open.cost)}
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-lg border border-gray-300 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="mr-2 font-mono text-sm font-bold text-gray-900">{selected.plate}</h3>
              {(Object.keys(METRICS) as Metric[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={metric === key}
                  onClick={() => setMetric(key)}
                  className={`cursor-pointer rounded-md border px-3 py-1 text-xs font-semibold ${
                    metric === key ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"
                  }`}
                >
                  {METRICS[key].label}
                </button>
              ))}
            </div>
            <BarChart
              data={chart}
              averageLine={average?.[metric] ?? null}
              unit={METRICS[metric].unit}
              decimals={METRICS[metric].decimals}
              legend={LEGEND}
              label={`${METRICS[metric].label} of ${selected.plate}`}
              emptyText={loading ? "Loading..." : "Two full tanks are needed."}
            />
          </div>

          {latest && (
            <div className="overflow-hidden rounded-lg border border-gray-300 bg-white">
              <h3 className="border-b border-gray-200 bg-gray-100 px-4 py-2.5 text-sm font-bold text-gray-900">Full Tank to Full Tank</h3>
              <div className="overflow-x-auto">
                <IntervalTable rows={[...selected.intervals].reverse()} />
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-lg border border-gray-300 bg-white">
            <h3 className="border-b border-gray-200 bg-gray-100 px-4 py-2.5 text-sm font-bold text-gray-900">
              Fuel Records ({selected.fills.length})
            </h3>
            <div className="overflow-x-auto">
              <table data-testid="fuel-records" className="w-full border-collapse text-left text-xs text-gray-900">
                <thead className="border-b border-gray-200 bg-gray-50 text-gray-700">
                  <tr>
                    <th className="px-2.5 py-2 font-semibold">Date</th>
                    {["Meter (KM)", "Litres", "Price / Litre", "Total Cost"].map((h) => (
                      <th key={h} className="px-2.5 py-2 text-right font-semibold">{h}</th>
                    ))}
                    <th className="px-2.5 py-2 font-semibold">Tank</th>
                    <th className="px-2.5 py-2 font-semibold">Filling Station</th>
                    <th className="px-2.5 py-2 font-semibold">Notes</th>
                    <th className="px-2.5 py-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {[...selected.fills].reverse().map((r) => (
                    <tr key={r.id}>
                      <td className={cell}>{r.date}</td>
                      <td className={right}>{num(r.meterReading, 1)}</td>
                      <td className={right}>{num(r.litres, 3)}</td>
                      <td className={right}>Rs. {num(r.pricePerLitre)}</td>
                      <td className={right}>Rs. {num(fuelCost(r))}</td>
                      <td className={`${cell} font-semibold`}>{r.fullTank ? "Full Tank" : "Not Full"}</td>
                      <td className="px-2.5 py-2">{r.station || "-"}</td>
                      <td className="px-2.5 py-2">{r.notes || "-"}</td>
                      <td className={right}>
                        <button
                          type="button"
                          onClick={() => openForm(r)}
                          className="mr-1 cursor-pointer rounded border border-gray-300 bg-white px-2 py-1 font-semibold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(r)}
                          className="cursor-pointer rounded border border-red-300 bg-white px-2 py-1 font-semibold text-red-700"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {printedAt > 0 &&
        selected &&
        createPortal(
          <div className="fuel-print">
            <style>{PRINT_CSS}</style>
            <h1 className="mb-3 text-lg font-bold">Sithumina Transport · Fuel · {selected.plate} · {todayYmd(printedAt)}</h1>
            <IntervalTable rows={[...selected.intervals].reverse()} />
          </div>,
          document.body
        )}
    </div>
  );
}
