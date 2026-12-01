/** How an online lorry is described to visitors. */
import type { Lorry } from "@/lib/mock-lorries";

export function availabilityLabel(
  lorry: Pick<Lorry, "status" | "hasAvailableSpace">,
  locale = "en"
): { text: string; tone: "available" | "trip" | "full" } {
  const open = lorry.hasAvailableSpace !== false;
  const onTrip = lorry.status === "on_trip";
  if (locale === "si") {
    return onTrip
      ? { text: open ? "ගමනක – ඉඩ ඇත" : "ගමනක – ඉඩ නැත", tone: open ? "trip" : "full" }
      : { text: open ? "දැන් ලබාගත හැක" : "සබැඳිව – ඉඩ නැත", tone: open ? "available" : "full" };
  }
  return onTrip
    ? { text: open ? "On Trip – Space Available" : "On Trip – Full", tone: open ? "trip" : "full" }
    : { text: open ? "Available Now" : "Online – Full", tone: open ? "available" : "full" };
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
