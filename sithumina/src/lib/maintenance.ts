/**
 * Vehicle Maintenance & Spare Parts calculation, comparison, and fault-alert logic.
 * Pure TypeScript module (no Firebase imports) so calculations are deterministic and testable.
 */

export const MAINTENANCE_PART_TYPES = [
  "Full Service",
  "Brake Drums",
  "Oil Change",
  "Tires",
  "Brake Pads / Liners",
  "Clutch Plate",
  "Battery",
  "Air / Oil Filter",
  "Gearbox / Differential Oil",
  "Suspension / Leaf Springs",
] as const;

export interface MaintenanceRecord {
  id: string;
  plate: string;
  vehicleType?: string;
  partType: string;
  date: string; // YYYY-MM-DD
  meterReading: number; // Odometer reading in KM
  cost?: number;
  garage?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type MaintenanceHealthStatus = "initial" | "normal" | "improved" | "warning";

export interface EnrichedMaintenanceRecord extends MaintenanceRecord {
  /** 1-based sequence number for this vehicle + partType */
  sequence: number;
  /** Previous meter reading for this same vehicle + partType */
  previousMeterReading: number | null;
  /** Auto-calculated KM run since previous service/replacement */
  distanceRunKm: number | null;
  /** Distance run in the immediately preceding replacement interval */
  previousRunKm: number | null;
  /** Average KM run across all prior intervals for this vehicle + partType */
  averageRunKm: number | null;
  /** Difference vs previous interval (positive = lasted longer, negative = wore out faster) */
  diffFromPrevKm: number | null;
  /** Percentage change vs previous interval */
  pctChangeFromPrev: number | null;
  /** Comparison status */
  healthStatus: MaintenanceHealthStatus;
  /** Human-readable alert/comparison message */
  alertMessage: string;
}

export interface VehicleMaintenanceSummary {
  plate: string;
  totalRecords: number;
  latestMeterReading: number | null;
  latestDate: string;
  warningCount: number;
  totalCost: number;
}

const normPlate = (v: string) => String(v || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
const normPart = (v: string) => String(v || "").trim().toLowerCase();

/**
 * Threshold for flagging a sharp drop in part lifespan:
 * If the new run is less than 65% of either the previous run or the historical average
 * (i.e. dropped by 35% or more), flag a Fault / Misuse Warning.
 */
const WARNING_RATIO = 0.65;
const IMPROVED_RATIO = 1.1;

/**
 * Computes auto-calculated distances, historical comparisons, and fault alerts
 * for a list of maintenance records across all vehicles and part types.
 */
export function analyzeMaintenanceHistory(records: MaintenanceRecord[]): EnrichedMaintenanceRecord[] {
  const groups = new Map<string, MaintenanceRecord[]>();
  for (const r of records) {
    const key = `${normPlate(r.plate)}::${normPart(r.partType)}`;
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }

  const enrichedAll: EnrichedMaintenanceRecord[] = [];

  for (const list of groups.values()) {
    // Chronological order: date ascending, then meterReading ascending, then createdAt ascending
    const sorted = [...list].sort(
      (a, b) =>
        (a.date || "").localeCompare(b.date || "") ||
        (Number(a.meterReading) || 0) - (Number(b.meterReading) || 0) ||
        (a.createdAt || 0) - (b.createdAt || 0)
    );

    const priorRuns: number[] = [];

    sorted.forEach((rec, idx) => {
      const meter = Number(rec.meterReading) || 0;
      const prevRec = idx > 0 ? sorted[idx - 1] : null;
      const previousMeterReading = prevRec ? Number(prevRec.meterReading) || 0 : null;
      const rawRun = previousMeterReading !== null ? Math.round((meter - previousMeterReading) * 10) / 10 : null;
      const distanceRunKm = rawRun !== null && rawRun >= 0 ? rawRun : null;

      const previousRunKm = priorRuns.length > 0 ? priorRuns[priorRuns.length - 1] : null;
      const averageRunKm =
        priorRuns.length > 0
          ? Math.round((priorRuns.reduce((s, n) => s + n, 0) / priorRuns.length) * 10) / 10
          : null;

      const diffFromPrevKm =
        distanceRunKm !== null && previousRunKm !== null
          ? Math.round((distanceRunKm - previousRunKm) * 10) / 10
          : null;
      const pctChangeFromPrev =
        diffFromPrevKm !== null && previousRunKm !== null && previousRunKm > 0
          ? Math.round((diffFromPrevKm / previousRunKm) * 100)
          : null;

      let healthStatus: MaintenanceHealthStatus = "initial";
      let alertMessage = "";

      if (distanceRunKm === null) {
        healthStatus = "initial";
        alertMessage = "Initial meter reading recorded";
      } else if (previousRunKm === null) {
        healthStatus = "normal";
        alertMessage = `Baseline interval: ${distanceRunKm.toLocaleString()} km`;
      } else {
        const belowPrev = previousRunKm > 0 && distanceRunKm < previousRunKm * WARNING_RATIO;
        const belowAvg = averageRunKm !== null && averageRunKm > 0 && distanceRunKm < averageRunKm * WARNING_RATIO;

        if (belowPrev || belowAvg) {
          healthStatus = "warning";
          const dropPct =
            previousRunKm > 0 ? Math.round(((previousRunKm - distanceRunKm) / previousRunKm) * 100) : 0;
          alertMessage = `Low mileage alert: ${distanceRunKm.toLocaleString()} km (${dropPct}% less than previous ${previousRunKm.toLocaleString()} km). Check vehicle usage or mechanical fault.`;
        } else if (previousRunKm > 0 && distanceRunKm >= previousRunKm * IMPROVED_RATIO) {
          healthStatus = "improved";
          alertMessage = `Increased by +${(distanceRunKm - previousRunKm).toLocaleString()} km vs previous`;
        } else {
          healthStatus = "normal";
          alertMessage =
            diffFromPrevKm !== null && diffFromPrevKm < 0
              ? `${diffFromPrevKm.toLocaleString()} km vs previous (normal range)`
              : `Normal lifespan (${distanceRunKm.toLocaleString()} km)`;
        }
      }

      if (distanceRunKm !== null && distanceRunKm > 0) {
        priorRuns.push(distanceRunKm);
      }

      enrichedAll.push({
        ...rec,
        sequence: idx + 1,
        previousMeterReading,
        distanceRunKm,
        previousRunKm,
        averageRunKm,
        diffFromPrevKm,
        pctChangeFromPrev,
        healthStatus,
        alertMessage,
      });
    });
  }

  return enrichedAll;
}

/**
 * Computes per-vehicle maintenance summary for all fleet vehicles.
 */
export function summarizeVehicles(
  enriched: EnrichedMaintenanceRecord[],
  plates: string[]
): VehicleMaintenanceSummary[] {
  const plateList = Array.from(
    new Set([...plates.map((p) => p.trim().toUpperCase()), ...enriched.map((r) => r.plate.trim().toUpperCase())])
  ).filter(Boolean);

  return plateList.map((plate) => {
    const key = normPlate(plate);
    const items = enriched.filter((r) => normPlate(r.plate) === key);
    let latestMeterReading: number | null = null;
    let latestDate = "";
    let warningCount = 0;
    let totalCost = 0;

    for (const item of items) {
      if (latestMeterReading === null || item.meterReading > latestMeterReading) {
        latestMeterReading = item.meterReading;
      }
      if (!latestDate || (item.date && item.date > latestDate)) {
        latestDate = item.date;
      }
      if (item.healthStatus === "warning") warningCount += 1;
      totalCost += Number(item.cost) || 0;
    }

    return {
      plate,
      totalRecords: items.length,
      latestMeterReading,
      latestDate,
      warningCount,
      totalCost: Math.round(totalCost * 100) / 100,
    };
  });
}
