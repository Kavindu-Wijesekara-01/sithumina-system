/** How an online lorry is described to visitors. */
import type { Lorry } from "@/lib/mock-lorries";

export type LorryTone = "available" | "trip" | "full" | "parked";

/**
 * The three things a rider can say: Loaded, Empty or Parking.
 * A parked lorry shows its town; a loaded one whether it has room; an empty one is available.
 */
export function availabilityLabel(
  lorry: Pick<Lorry, "status" | "hasAvailableSpace"> & Partial<Pick<Lorry, "availabilityMode" | "parkedTown">>,
  locale = "en"
): { text: string; tone: LorryTone } {
  const open = lorry.hasAvailableSpace !== false;
  const onTrip = lorry.status === "on_trip";
  if (lorry.availabilityMode === "standby") {
    const town = (lorry.parkedTown || "").trim();
    return locale === "si"
      ? { text: town ? `නවතා ඇත – ${town}` : "නවතා ඇත", tone: "parked" }
      : { text: town ? `Parked at ${town}` : "Parked", tone: "parked" };
  }
  if (locale === "si") {
    return onTrip
      ? { text: open ? "පටවා ගමනක – ඉඩ ඇත" : "පටවා ගමනක – ඉඩ නැත", tone: open ? "trip" : "full" }
      : { text: open ? "හිස් – දැන් ලබාගත හැක" : "හිස් – ඉඩ නැත", tone: open ? "available" : "full" };
  }
  return onTrip
    ? { text: open ? "Loaded / On Trip – Space Available" : "Loaded / On Trip – Full", tone: open ? "trip" : "full" }
    : { text: open ? "Empty – Available Now" : "Empty – Full", tone: open ? "available" : "full" };
}

/** "Updated 4m ago", from when the server last heard from the lorry. */
export function updatedAgo(updatedAt: number | undefined, locale = "en"): string {
  if (!updatedAt) return "";
  const minutes = Math.max(0, Math.floor((Date.now() - updatedAt) / 60000));
  if (minutes < 1) return locale === "si" ? "දැන් යාවත්කාලීන විය" : "Updated just now";
  const hours = Math.floor(minutes / 60);
  if (locale === "si") return hours ? `පැය ${hours}කට පෙර` : `මිනිත්තු ${minutes}කට පෙර`;
  return hours ? `Updated ${hours}h ago` : `Updated ${minutes}m ago`;
}

const colomboDay = (ms: number) => new Date(ms + 5.5 * 3600e3).toISOString().slice(0, 10);

function whenText(ms: number, locale: string): string {
  const time = new Date(ms).toLocaleTimeString(locale === "si" ? "si-LK" : "en-GB", {
    timeZone: "Asia/Colombo",
    hour: "2-digit",
    minute: "2-digit",
  });
  if (colomboDay(ms) === colomboDay(Date.now())) return time;
  const day = new Date(ms).toLocaleDateString("en-GB", { timeZone: "Asia/Colombo", weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${time}`;
}

/** "Expected empty about 14:30 at Galle" for a loaded lorry; empty text for any other. */
export function emptyLabel(
  lorry: Pick<Lorry, "status" | "emptyAt" | "emptyTown" | "emptyTime" | "endLocation">,
  locale = "en"
): string {
  if (lorry.status !== "on_trip") return "";
  const town = lorry.emptyTown || lorry.endLocation || "";
  const at = town ? (locale === "si" ? ` – ${town}` : ` at ${town}`) : "";
  if (lorry.emptyAt) {
    if (lorry.emptyAt < Date.now()) {
      return locale === "si" ? `ඉක්මනින් හිස් වේ${at}` : `Expected to be empty soon${at}`;
    }
    return locale === "si"
      ? `හිස් වීමට බලාපොරොත්තු වන වේලාව ${whenText(lorry.emptyAt, locale)}${at}`
      : `Expected empty about ${whenText(lorry.emptyAt, locale)}${at}`;
  }
  const driverSaid = (lorry.emptyTime || "").trim();
  if (driverSaid && !/^ready now$/i.test(driverSaid)) {
    return locale === "si" ? `හිස් වීම: ${driverSaid}${at}` : `Expected empty: ${driverSaid}${at}`;
  }
  return town ? (locale === "si" ? `${town} වෙත` : `Heading to ${town}`) : "";
}
