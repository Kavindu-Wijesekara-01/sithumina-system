/** The vehicle data is typed in many styles; these tidy it for the cards. */

/** Drops the "Cargo Space" and "(1,000 kg)" endings, which do not fit; the title keeps the full text. */
const brief = (value = "") => value.replace(/\s*(cargo space|\([^)]*\))\s*$/i, "") || value;

/** "1Tons" -> "1 Tons", "800KG" -> "800 kg": the vehicle data is typed in many styles. */
export const tidyWeight = (value = "") => {
  const spaced = brief(value).replace(/(\d)([A-Za-z])/g, "$1 $2").trim();
  const text = /^[\d.,\s]+[A-Z]+$/.test(spaced) ? spaced.toLowerCase() : spaced;
  return text.replace(/^([\d.,]+) tons?$/i, (_, n) => `${n} ${n === "1" ? "ton" : "tons"}`);
};

/** "7ft x 5ft x 5.5ft" -> "7 × 5 × 5.5 ft" so the three sizes fit on one line. */
export const tidySize = (value = "") => {
  const text = brief(value).replace(/\s*[xX*]\s*/g, " × ");
  if (!text.includes("×")) return text;
  return text.replace(/(\d)\s*ft(?=\s*×)/gi, "$1").replace(/(\d)\s*ft\b/i, "$1 ft");
};

/** The vehicle type is sometimes typed with the plate in it, and the plate has its own place on the card. */
export const vehicleName = (type: string, plate: string) => {
  const pattern = plate
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("[\\s-]*");
  const cleaned = pattern ? type.replace(new RegExp(pattern, "i"), "") : type;
  const tidy = cleaned.replace(/[\s-]+$/g, "").replace(/^[\s-]+/g, "").replace(/\s{2,}/g, " ");
  const text = tidy || type;
  // "MAXIMO" typed in capitals reads as shouting next to the light plate
  return text === text.toUpperCase() ? text.charAt(0) + text.slice(1).toLowerCase() : text;
};
