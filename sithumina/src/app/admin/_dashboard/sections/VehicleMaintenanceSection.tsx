"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { collection, onSnapshot, orderBy, query, limit } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  getMaintenanceRecordsAction,
  saveMaintenanceRecordAction,
  deleteMaintenanceRecordAction,
} from "@/actions/maintenance";
import {
  MAINTENANCE_PART_TYPES,
  analyzeMaintenanceHistory,
  summarizeVehicles,
  type EnrichedMaintenanceRecord,
  type MaintenanceRecord,
} from "@/lib/maintenance";
import { todayYmd } from "@/lib/ledger";
import BarChart from "@/components/admin/BarChart";
import type { Admin } from "../state/useAdminDashboard";

const normPlate = (v: string) => String(v || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

const PRINT_CSS = `
.maint-print { display: none; }
@media print {
  @page { size: A4 landscape; margin: 10mm; }
  body > *:not(.maint-print) { display: none !important; }
  html, body { background: #fff !important; }
  .maint-print { display: block; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .maint-print table { font-size: 9px; width: 100%; border-collapse: collapse; }
  .maint-print th, .maint-print td { padding: 4px 6px; border: 1px solid #D1D5DB; }
}
`;

export default function VehicleMaintenanceSection({ admin }: { admin: Admin }) {
  const { activeNav, fleetVehicles, showToast } = admin;

  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlate, setSelectedPlate] = useState<string>("");
  const [selectedPartFilter, setSelectedPartFilter] = useState<string>("all");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [printedAt, setPrintedAt] = useState(0);

  // Form state
  const [formPlate, setFormPlate] = useState("");
  const [formPartSelect, setFormPartSelect] = useState<string>(MAINTENANCE_PART_TYPES[0]);
  const [formCustomPart, setFormCustomPart] = useState("");
  const [formDate, setFormDate] = useState(todayYmd());
  const [formMeter, setFormMeter] = useState("");
  const [formCost, setFormCost] = useState("");
  const [formGarage, setFormGarage] = useState("");
  const [formNotes, setFormNotes] = useState("");

  useEffect(() => {
    if (activeNav !== "maintenance") return;
    let active = true;
    setLoading(true);

    const loadFallback = async () => {
      try {
        const res = await getMaintenanceRecordsAction();
        if (active && res.success) {
          setRecords(res.data);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    let unsub = () => {};
    try {
      const q = query(collection(db, "vehicle_maintenance"), orderBy("date", "desc"), limit(2000));
      unsub = onSnapshot(
        q,
        (snap) => {
          if (!active) return;
          const items: MaintenanceRecord[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              plate: String(data.plate || "").trim().toUpperCase(),
              vehicleType: String(data.vehicleType || "").trim(),
              partType: String(data.partType || "").trim(),
              date: String(data.date || "").trim(),
              meterReading: Number(data.meterReading) || 0,
              cost: Number(data.cost) > 0 ? Number(data.cost) : undefined,
              garage: data.garage ? String(data.garage).trim() : undefined,
              notes: data.notes ? String(data.notes).trim() : undefined,
              createdAt: Number(data.createdAt) || 0,
              updatedAt: Number(data.updatedAt) || Number(data.createdAt) || 0,
            };
          });
          setRecords(items);
          setLoading(false);
        },
        () => {
          void loadFallback();
        }
      );
    } catch {
      void loadFallback();
    }

    return () => {
      active = false;
      unsub();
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

  const enrichedAll = useMemo(() => analyzeMaintenanceHistory(records), [records]);

  const fleetPlates = useMemo(
    () => fleetVehicles.map((v) => String(v.plate || "").trim().toUpperCase()).filter(Boolean),
    [fleetVehicles]
  );

  const vehicleSummaries = useMemo(
    () => summarizeVehicles(enrichedAll, fleetPlates),
    [enrichedAll, fleetPlates]
  );

  // Auto-select first vehicle if none selected yet
  useEffect(() => {
    if (!selectedPlate && vehicleSummaries.length > 0) {
      setSelectedPlate(vehicleSummaries[0].plate);
    }
  }, [selectedPlate, vehicleSummaries]);

  const selectedVehicleRecords = useMemo(() => {
    if (!selectedPlate) return [];
    const key = normPlate(selectedPlate);
    return enrichedAll
      .filter((r) => normPlate(r.plate) === key)
      .sort(
        (a, b) =>
          (b.date || "").localeCompare(a.date || "") ||
          b.meterReading - a.meterReading ||
          b.createdAt - a.createdAt
      );
  }, [enrichedAll, selectedPlate]);

  const vehicleParts = useMemo(() => {
    const map = new Map<string, { count: number; warnings: number }>();
    for (const r of selectedVehicleRecords) {
      const cur = map.get(r.partType) || { count: 0, warnings: 0 };
      cur.count += 1;
      if (r.healthStatus === "warning") cur.warnings += 1;
      map.set(r.partType, cur);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [selectedVehicleRecords]);

  const filteredRecords = useMemo(() => {
    if (selectedPartFilter === "all") return selectedVehicleRecords;
    return selectedVehicleRecords.filter((r) => r.partType === selectedPartFilter);
  }, [selectedVehicleRecords, selectedPartFilter]);

  const activeWarnings = useMemo(
    () => filteredRecords.filter((r) => r.healthStatus === "warning"),
    [filteredRecords]
  );

  // Chronological chart data (only intervals with calculated distanceRunKm > 0)
  const chartSource = useMemo(() => {
    const chrono = [...filteredRecords].sort(
      (a, b) =>
        (a.date || "").localeCompare(b.date || "") ||
        a.meterReading - b.meterReading ||
        a.createdAt - b.createdAt
    );
    return chrono.filter((r) => r.distanceRunKm !== null && r.distanceRunKm > 0);
  }, [filteredRecords]);

  const chartAvg = useMemo(() => {
    if (chartSource.length === 0) return null;
    const sum = chartSource.reduce((s, r) => s + (r.distanceRunKm || 0), 0);
    return Math.round((sum / chartSource.length) * 10) / 10;
  }, [chartSource]);

  const chartData = useMemo(
    () =>
      chartSource.map((r) => ({
        label: selectedPartFilter === "all" ? r.partType.slice(0, 12) : `#${r.sequence}`,
        subLabel: r.date,
        value: r.distanceRunKm || 0,
        color:
          r.healthStatus === "warning"
            ? "#DC2626"
            : r.healthStatus === "improved"
              ? "#059669"
              : "#2563EB",
      })),
    [chartSource, selectedPartFilter]
  );

  const resolvedFormPart = formPartSelect === "__custom__" ? formCustomPart.trim() : formPartSelect;

  // Live preview of auto-calculated KM & comparison while typing in the form
  const livePreview = useMemo(() => {
    const meterNum = Number(formMeter);
    if (!formPlate || !resolvedFormPart || !Number.isFinite(meterNum) || meterNum <= 0) return null;
    const simulated: MaintenanceRecord[] = [
      ...records.filter((r) => r.id !== editingId),
      {
        id: "__preview__",
        plate: formPlate.trim().toUpperCase(),
        partType: resolvedFormPart,
        date: formDate || todayYmd(),
        meterReading: meterNum,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];
    const analyzed = analyzeMaintenanceHistory(simulated);
    return analyzed.find((r) => r.id === "__preview__") || null;
  }, [records, editingId, formPlate, resolvedFormPart, formDate, formMeter]);

  const openAddForm = (plate?: string) => {
    const targetPlate = plate || selectedPlate || vehicleSummaries[0]?.plate || "";
    setEditingId(null);
    setFormPlate(targetPlate);
    setFormPartSelect(
      selectedPartFilter !== "all" && (MAINTENANCE_PART_TYPES as readonly string[]).includes(selectedPartFilter)
        ? selectedPartFilter
        : MAINTENANCE_PART_TYPES[0]
    );
    setFormCustomPart(
      selectedPartFilter !== "all" && !(MAINTENANCE_PART_TYPES as readonly string[]).includes(selectedPartFilter)
        ? selectedPartFilter
        : ""
    );
    if (selectedPartFilter !== "all" && !(MAINTENANCE_PART_TYPES as readonly string[]).includes(selectedPartFilter)) {
      setFormPartSelect("__custom__");
    }
    setFormDate(todayYmd());
    setFormMeter("");
    setFormCost("");
    setFormGarage("");
    setFormNotes("");
    setShowForm(true);
  };

  const openEditForm = (rec: EnrichedMaintenanceRecord) => {
    setEditingId(rec.id);
    setFormPlate(rec.plate);
    if ((MAINTENANCE_PART_TYPES as readonly string[]).includes(rec.partType)) {
      setFormPartSelect(rec.partType);
      setFormCustomPart("");
    } else {
      setFormPartSelect("__custom__");
      setFormCustomPart(rec.partType);
    }
    setFormDate(rec.date || todayYmd());
    setFormMeter(String(rec.meterReading));
    setFormCost(rec.cost ? String(rec.cost) : "");
    setFormGarage(rec.garage || "");
    setFormNotes(rec.notes || "");
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPlate.trim()) {
      showToast("Please select a vehicle.", "error");
      return;
    }
    if (!resolvedFormPart) {
      showToast("Please enter a part or service type.", "error");
      return;
    }
    const meterNum = Number(formMeter);
    if (!Number.isFinite(meterNum) || meterNum < 0) {
      showToast("Please enter a valid meter reading.", "error");
      return;
    }

    const matchedVehicle = fleetVehicles.find((v) => normPlate(v.plate) === normPlate(formPlate));
    setSaving(true);
    try {
      const res = await saveMaintenanceRecordAction({
        id: editingId || undefined,
        plate: formPlate.trim().toUpperCase(),
        vehicleType: matchedVehicle?.vehicleType || "",
        partType: resolvedFormPart,
        date: formDate,
        meterReading: meterNum,
        cost: formCost ? Number(formCost) : undefined,
        garage: formGarage.trim() || undefined,
        notes: formNotes.trim() || undefined,
      });
      if (res.success) {
        setRecords((prev) => {
          const exists = prev.some((r) => r.id === res.data.id);
          return exists ? prev.map((r) => (r.id === res.data.id ? res.data : r)) : [res.data, ...prev];
        });
        setSelectedPlate(res.data.plate);
        setShowForm(false);
        setEditingId(null);
        showToast(editingId ? "Maintenance record updated." : "Maintenance record saved.", "success");
      } else {
        showToast(res.error || "Failed to save record.", "error");
      }
    } catch {
      showToast("Error saving maintenance record.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rec: EnrichedMaintenanceRecord) => {
    if (!window.confirm(`Delete ${rec.partType} record on ${rec.date} (${rec.plate})?`)) return;
    const res = await deleteMaintenanceRecordAction(rec.id);
    if (res.success) {
      setRecords((prev) => prev.filter((r) => r.id !== rec.id));
      showToast("Record deleted.", "success");
    } else {
      showToast(res.error || "Failed to delete record.", "error");
    }
  };

  if (activeNav !== "maintenance") return null;

  const totalAlertsAllVehicles = vehicleSummaries.reduce((s, v) => s + v.warningCount, 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Top Action Bar */}
      <div className="bg-white border border-gray-300 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-bold text-gray-900">
            Vehicles ({vehicleSummaries.length})
          </h2>
          {totalAlertsAllVehicles > 0 && (
            <span className="px-2.5 py-1 rounded-md bg-red-100 border border-red-300 text-red-800 text-xs font-bold">
              {totalAlertsAllVehicles} Low Mileage Alert{totalAlertsAllVehicles === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openAddForm()}
            className="px-4 py-2 rounded-md bg-gray-900 text-white text-xs font-bold cursor-pointer"
          >
            + Add Service / Part Log
          </button>
          <button
            type="button"
            disabled={!selectedPlate || filteredRecords.length === 0}
            onClick={() => setPrintedAt(Date.now())}
            className="px-3.5 py-2 rounded-md border border-gray-300 bg-white text-gray-900 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Print
          </button>
        </div>
      </div>

      {/* All Vehicles Grid (supports 16+ lorries) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {vehicleSummaries.map((v) => {
          const isSelected = normPlate(v.plate) === normPlate(selectedPlate);
          return (
            <button
              key={v.plate}
              type="button"
              onClick={() => {
                setSelectedPlate(v.plate);
                setSelectedPartFilter("all");
              }}
              className={`text-left p-3 rounded-lg border cursor-pointer flex flex-col gap-1 ${
                isSelected
                  ? "bg-gray-900 text-white border-gray-900"
                  : v.warningCount > 0
                    ? "bg-red-50 border-red-300 text-gray-900"
                    : "bg-white border-gray-300 text-gray-900 hover:bg-gray-50"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-xs font-bold truncate">{v.plate}</span>
                {v.warningCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold shrink-0">
                    ! {v.warningCount}
                  </span>
                )}
              </div>
              <div className={`text-[11px] font-mono ${isSelected ? "text-gray-300" : "text-gray-600"}`}>
                {v.latestMeterReading !== null ? `${v.latestMeterReading.toLocaleString()} km` : "No meter log"}
              </div>
              <div className={`text-[11px] ${isSelected ? "text-gray-400" : "text-gray-500"}`}>
                {v.totalRecords} log{v.totalRecords === 1 ? "" : "s"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Add / Edit Maintenance Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-white border-2 border-gray-900 rounded-lg p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between border-b border-gray-200 pb-2.5">
            <h3 className="text-sm font-bold text-gray-900">
              {editingId ? "Edit Maintenance Log" : "New Service / Spare Part Log"}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="text-gray-600 hover:text-gray-900 font-bold text-sm px-2 py-0.5 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Vehicle (Lorry) *</label>
              <select
                required
                value={formPlate}
                onChange={(e) => setFormPlate(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-mono font-semibold text-gray-900 focus:border-gray-900 focus:outline-none"
              >
                <option value="">Select Vehicle</option>
                {vehicleSummaries.map((v) => (
                  <option key={v.plate} value={v.plate}>
                    {v.plate}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Part / Service Type *</label>
              <select
                value={formPartSelect}
                onChange={(e) => setFormPartSelect(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-900 focus:border-gray-900 focus:outline-none"
              >
                {MAINTENANCE_PART_TYPES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
                <option value="__custom__">Other (Type Part Name)</option>
              </select>
            </div>

            {formPartSelect === "__custom__" && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Custom Part Name *</label>
                <input
                  type="text"
                  required
                  value={formCustomPart}
                  onChange={(e) => setFormCustomPart(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Date *</label>
              <input
                type="date"
                required
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-mono text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Meter Reading (KM) *</label>
              <input
                type="number"
                required
                min="0"
                step="0.1"
                value={formMeter}
                onChange={(e) => setFormMeter(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-mono font-bold text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Cost (LKR)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={formCost}
                onChange={(e) => setFormCost(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm font-mono text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Garage / Mechanic</label>
              <input
                type="text"
                value={formGarage}
                onChange={(e) => setFormGarage(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">Notes</label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-md border border-gray-300 bg-white text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
          </div>

          {/* Live Auto-Calculation & Alert Preview */}
          {livePreview && (
            <div
              className={`p-3.5 rounded-md border text-xs flex flex-wrap items-center justify-between gap-2 ${
                livePreview.healthStatus === "warning"
                  ? "bg-red-50 border-red-400 text-red-900"
                  : livePreview.healthStatus === "improved"
                    ? "bg-emerald-50 border-emerald-400 text-emerald-900"
                    : "bg-gray-50 border-gray-300 text-gray-900"
              }`}
            >
              <div className="flex flex-wrap items-center gap-3 font-mono font-bold">
                {livePreview.previousMeterReading !== null ? (
                  <>
                    <span>Previous Meter: {livePreview.previousMeterReading.toLocaleString()} km</span>
                    <span>→</span>
                    <span>
                      Distance Run: {livePreview.distanceRunKm !== null ? `${livePreview.distanceRunKm.toLocaleString()} km` : "Invalid (lower than previous)"}
                    </span>
                  </>
                ) : (
                  <span>First record for {resolvedFormPart} on {formPlate}</span>
                )}
              </div>
              <div className="font-semibold">{livePreview.alertMessage}</div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="px-4 py-2 rounded-md border border-gray-300 bg-white text-xs font-semibold text-gray-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-md bg-gray-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving..." : editingId ? "Update Record" : "Save Record"}
            </button>
          </div>
        </form>
      )}

      {/* Selected Vehicle Details, Part Filter, Alerts, Bar Chart & History Table */}
      {selectedPlate && (
        <div className="flex flex-col gap-4">
          {/* Part Filter Chips */}
          <div className="bg-white border border-gray-300 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-sm font-bold text-gray-900 mr-2">{selectedPlate}</span>
              <button
                type="button"
                onClick={() => setSelectedPartFilter("all")}
                className={`px-3 py-1 rounded-md border text-xs font-semibold cursor-pointer ${
                  selectedPartFilter === "all"
                    ? "bg-gray-900 text-white border-gray-900"
                    : "bg-white text-gray-700 border-gray-300"
                }`}
              >
                All Parts ({selectedVehicleRecords.length})
              </button>
              {vehicleParts.map(([part, info]) => (
                <button
                  key={part}
                  type="button"
                  onClick={() => setSelectedPartFilter(part)}
                  className={`px-3 py-1 rounded-md border text-xs font-semibold cursor-pointer flex items-center gap-1.5 ${
                    selectedPartFilter === part
                      ? "bg-gray-900 text-white border-gray-900"
                      : info.warnings > 0
                        ? "bg-red-50 text-red-900 border-red-300"
                        : "bg-white text-gray-700 border-gray-300"
                  }`}
                >
                  <span>{part} ({info.count})</span>
                  {info.warnings > 0 && (
                    <span className="px-1 rounded bg-red-600 text-white text-[10px] font-bold">!</span>
                  )}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => openAddForm(selectedPlate)}
              className="px-3 py-1.5 rounded-md border border-gray-900 bg-white text-gray-900 text-xs font-bold cursor-pointer"
            >
              + Log for {selectedPlate}
            </button>
          </div>

          {/* Active Fault / Low Mileage Alerts */}
          {activeWarnings.length > 0 && (
            <div className="bg-red-50 border-2 border-red-400 rounded-lg p-4 flex flex-col gap-2">
              <h3 className="text-sm font-bold text-red-900">
                Abnormal Wear / Low Mileage Alerts ({activeWarnings.length})
              </h3>
              <div className="flex flex-col gap-1.5">
                {activeWarnings.map((w) => (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-md bg-white border border-red-200 text-xs text-red-900 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <strong className="font-bold">{w.partType}</strong>{" "}
                      <span className="font-mono text-gray-600">({w.date})</span> — {w.alertMessage}
                    </div>
                    <span className="font-mono font-bold text-red-700">
                      {w.distanceRunKm?.toLocaleString()} km
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bar Chart Comparison */}
          <div className="bg-white border border-gray-300 rounded-lg p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-gray-900">
                Distance Run per Replacement (KM) — {selectedPlate}
                {selectedPartFilter !== "all" ? ` · ${selectedPartFilter}` : ""}
              </h3>
              {chartAvg !== null && (
                <span className="text-xs font-mono font-bold text-gray-700">
                  Average: {chartAvg.toLocaleString()} km
                </span>
              )}
            </div>
            <BarChart
              data={chartData}
              averageLine={chartAvg}
              unit="km"
              emptyText="Add at least 2 meter readings for the same part to view the KM comparison chart."
            />
          </div>

          {/* Detailed History Table */}
          <div className="bg-white border border-gray-300 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-gray-100 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900">
                Maintenance History ({filteredRecords.length})
              </h3>
            </div>
            {loading ? (
              <div className="p-6 text-center text-xs text-gray-500">Loading records...</div>
            ) : filteredRecords.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No maintenance records for {selectedPlate}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-700">
                    <tr>
                      <th className="px-3 py-2 font-semibold">#</th>
                      <th className="px-3 py-2 font-semibold">Date</th>
                      <th className="px-3 py-2 font-semibold">Part / Service</th>
                      <th className="px-3 py-2 font-semibold text-right">Meter (KM)</th>
                      <th className="px-3 py-2 font-semibold text-right">Prev Meter</th>
                      <th className="px-3 py-2 font-semibold text-right">Distance Run</th>
                      <th className="px-3 py-2 font-semibold text-right">vs Previous</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                      <th className="px-3 py-2 font-semibold text-right">Cost</th>
                      <th className="px-3 py-2 font-semibold">Notes</th>
                      <th className="px-3 py-2 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredRecords.map((r) => (
                      <tr
                        key={r.id}
                        className={r.healthStatus === "warning" ? "bg-red-50/70" : "bg-white"}
                      >
                        <td className="px-3 py-2 font-mono font-bold text-gray-600">#{r.sequence}</td>
                        <td className="px-3 py-2 font-mono text-gray-900 whitespace-nowrap">{r.date}</td>
                        <td className="px-3 py-2 font-semibold text-gray-900">{r.partType}</td>
                        <td className="px-3 py-2 font-mono font-bold text-right text-gray-900">
                          {r.meterReading.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 font-mono text-right text-gray-600">
                          {r.previousMeterReading !== null ? r.previousMeterReading.toLocaleString() : "—"}
                        </td>
                        <td className="px-3 py-2 font-mono font-bold text-right text-gray-900">
                          {r.distanceRunKm !== null ? `${r.distanceRunKm.toLocaleString()} km` : "Initial"}
                        </td>
                        <td
                          className={`px-3 py-2 font-mono font-bold text-right whitespace-nowrap ${
                            r.diffFromPrevKm === null
                              ? "text-gray-400"
                              : r.diffFromPrevKm < 0
                                ? "text-red-700"
                                : "text-emerald-700"
                          }`}
                        >
                          {r.diffFromPrevKm !== null
                            ? `${r.diffFromPrevKm >= 0 ? "+" : ""}${r.diffFromPrevKm.toLocaleString()} km${
                                r.pctChangeFromPrev !== null ? ` (${r.pctChangeFromPrev >= 0 ? "+" : ""}${r.pctChangeFromPrev}%)` : ""
                              }`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {r.healthStatus === "warning" ? (
                            <span className="px-2 py-0.5 rounded bg-red-600 text-white font-bold">
                              Low Mileage Alert
                            </span>
                          ) : r.healthStatus === "improved" ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">
                              Improved
                            </span>
                          ) : r.healthStatus === "normal" ? (
                            <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold">
                              Normal
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold">
                              Initial
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-right text-gray-800 whitespace-nowrap">
                          {r.cost ? `Rs. ${r.cost.toLocaleString()}` : "—"}
                        </td>
                        <td className="px-3 py-2 text-gray-700 max-w-[200px] truncate" title={r.notes || r.garage || ""}>
                          {[r.garage, r.notes].filter(Boolean).join(" · ") || "—"}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditForm(r)}
                            className="px-2 py-1 rounded border border-gray-300 bg-white text-gray-900 font-semibold cursor-pointer mr-1"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(r)}
                            className="px-2 py-1 rounded border border-red-300 bg-white text-red-700 font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Maintenance Report */}
      {printedAt > 0 &&
        createPortal(
          <div className="maint-print">
            <style>{PRINT_CSS}</style>
            <h1 className="text-lg font-bold">
              Sithumina Transport · Vehicle Maintenance Report ({selectedPlate})
            </h1>
            <p className="text-xs mb-3">
              Part Filter: {selectedPartFilter === "all" ? "All Parts" : selectedPartFilter} · Printed{" "}
              {todayYmd(printedAt)}
            </p>
            <div className="mb-4">
              <BarChart data={chartData} averageLine={chartAvg} unit="km" />
            </div>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Date</th>
                  <th>Part / Service</th>
                  <th>Meter (KM)</th>
                  <th>Prev Meter</th>
                  <th>Distance Run (KM)</th>
                  <th>vs Previous</th>
                  <th>Status</th>
                  <th>Cost (Rs)</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((r) => (
                  <tr key={r.id}>
                    <td>#{r.sequence}</td>
                    <td>{r.date}</td>
                    <td>{r.partType}</td>
                    <td>{r.meterReading.toLocaleString()}</td>
                    <td>{r.previousMeterReading !== null ? r.previousMeterReading.toLocaleString() : "—"}</td>
                    <td>{r.distanceRunKm !== null ? r.distanceRunKm.toLocaleString() : "Initial"}</td>
                    <td>{r.diffFromPrevKm !== null ? `${r.diffFromPrevKm >= 0 ? "+" : ""}${r.diffFromPrevKm.toLocaleString()} km` : "—"}</td>
                    <td>{r.healthStatus === "warning" ? "LOW MILEAGE ALERT" : r.healthStatus}</td>
                    <td>{r.cost ? r.cost.toLocaleString() : "—"}</td>
                    <td>{[r.garage, r.notes].filter(Boolean).join(" · ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
          document.body
        )}
    </div>
  );
}
