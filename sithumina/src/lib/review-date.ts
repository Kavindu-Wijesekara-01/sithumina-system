/**
 * Reviews keep the date the customer entered as YYYY-MM-DD. Older reviews hold
 * words such as "Just now", which are not worth showing once a day has passed.
 */
export function formatReviewDate(value: string | undefined, locale: "en" | "si"): string {
  const text = (value || "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return /^(just now|recently)$/i.test(text) ? "" : text;
  const day = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return day.toLocaleDateString(locale === "si" ? "si-LK" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
