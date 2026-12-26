/** The summary breakdown and one-line-per-hire tables of the Reports tab. */
import { formatRs } from "@/lib/commission";
import BookingLink from "@/components/admin/BookingLink";
import { TripDirectionBadge } from "@/components/TripDirection";
import { HIRE_STATUS_LABEL, reportTotals, type BreakdownLine, type HireRow, type HireStatus } from "@/lib/booking-report";

export const km = (value: number) => `${value.toLocaleString("en-US")} km`;

const ROW_TINT: Record<HireStatus, string> = {
 unpaid: "bg-red-50",
 part_paid: "bg-amber-50",
 not_quoted: "bg-amber-50",
 paid: "bg-white",
 owner_collected: "bg-white",
};
const EDGE: Record<HireStatus, string> = {
 unpaid: "border-l-4 border-l-red-600",
 part_paid: "border-l-4 border-l-amber-500",
 not_quoted: "border-l-4 border-l-amber-500",
 paid: "border-l-4 border-l-transparent",
 owner_collected: "border-l-4 border-l-transparent",
};
const BADGE: Record<HireStatus, string> = {
 unpaid: "bg-red-100 border-red-300 text-red-800",
 part_paid: "bg-amber-100 border-amber-300 text-amber-900",
 not_quoted: "bg-amber-100 border-amber-300 text-amber-900",
 paid: "bg-emerald-50 border-emerald-300 text-emerald-800",
 owner_collected: "bg-sky-50 border-sky-300 text-sky-800",
};

const cell = "px-1.5 py-1.5 whitespace-nowrap";
const number = `${cell} text-right tabular-nums`;

const sub = "mt-0.5 block text-gray-500";
const some = (n: number, text: string) => (n > 0 ? text : <span className="text-gray-400">-</span>);

export function HireTable({ rows, all, showCommission }: { rows: HireRow[]; all: HireRow[]; showCommission: boolean }) {
  // Totals always cover every matching hire, not only the lines on screen
  const t = reportTotals(all);
  const headings: Array<[label: string, numeric?: boolean]> = [
    ["Booking"], ["Customer"], ["Route"], ["Rider / Vehicle"],
    ["Booked KM", true], ["Extra KM", true], ["Total KM", true],
    ["Booked Hours", true], ["Extra Hours", true], ["Total Hours", true],
    ["Booking Price", true], ["Extra KM Charge", true], ["Extra Hour Charge", true], ["Total Price", true],
    ["Paid", true], ["Pending", true],
    ...(showCommission ? ([["Commission", true]] as Array<[string, boolean]>) : []),
    ["Status"],
  ];
  return (
    <table data-testid="hire-table" className="w-full text-[11px] leading-tight text-gray-900">
      <thead>
        <tr className="border-b border-gray-300 bg-gray-50 text-left align-bottom text-gray-600">
          {headings.map(([label, numeric], i) => (
            <th
              key={label}
              className={`px-1.5 py-1.5 font-semibold ${numeric ? "text-right" : ""} ${i === 0 ? "border-l-4 border-l-transparent" : ""}`}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
        {rows.map((r) => (
          <tr key={r.id} data-booking={r.id} data-status={r.status} className={`align-top ${ROW_TINT[r.status]}`}>
            <td className={`${cell} ${EDGE[r.status]}`}>
              <BookingLink id={r.id} className="font-semibold" />
              {r.isReturn && <span className="ml-1 text-sky-700">Return</span>}
              <span className={`${sub} tabular-nums`}>{r.day || "No date"}</span>
            </td>
            <td className={cell}>
              <span className="block max-w-[8.5rem] truncate" title={r.customerName}>{r.customerName || "-"}</span>
              <span className={`${sub} tabular-nums`}>{r.customerPhone || "-"}</span>
            </td>
            <td className={cell}>
              <span className="block max-w-[11rem] truncate" title={`${r.pickup} to ${r.delivery}`}>
                {r.pickup || "?"} &rarr; {r.delivery || "?"}
              </span>
              <TripDirectionBadge value={r.tripDirection} className="mt-0.5 !text-[11px]" />
            </td>
            <td className={cell}>
              <span className="block max-w-[8rem] truncate" title={`${r.personName} ${r.personKey}`}>
                {r.personName || "Not assigned"}
                {r.external && <span className="ml-1 text-sky-700">(Owner)</span>}
              </span>
              <span className={`${sub} font-mono`}>{r.plate || "-"}</span>
            </td>
            <td className={number}>{some(r.usage.bookedKm, km(r.usage.bookedKm))}</td>
            <td className={`${number} font-semibold text-amber-800`}>{some(r.usage.extraKm, `+${km(r.usage.extraKm)}`)}</td>
            <td
              className={`${number} font-semibold`}
              title={r.distance.source === "estimated" ? "Estimated from the route" : undefined}
            >
              {some(r.distance.km, `${r.distance.source === "estimated" ? "~" : ""}${km(r.distance.km)}`)}
            </td>
            <td className={number}>{some(r.usage.bookedHours, `${r.usage.bookedHours} h`)}</td>
            <td className={`${number} font-semibold text-amber-800`}>{some(r.usage.extraHours, `+${r.usage.extraHours} h`)}</td>
            <td className={`${number} font-semibold`}>{some(r.usage.totalHours, `${r.usage.totalHours} h`)}</td>
            <td className={number}>{some(r.basePrice, formatRs(r.basePrice))}</td>
            <td className={number}>
              {some(r.extraKmCharge, formatRs(r.extraKmCharge))}
              {r.extraKmCharge > 0 && <span className={sub}>{r.usage.extraKm} km × {r.extraKmRate}</span>}
            </td>
            <td className={number}>
              {some(r.extraHourCharge, formatRs(r.extraHourCharge))}
              {r.extraHourCharge > 0 && <span className={sub}>{r.usage.extraHours} h × {r.extraHourRate}</span>}
            </td>
            <td className={`${number} font-bold`}>{some(r.fare, formatRs(r.fare))}</td>
            <td className={number}>
              {r.external ? <span className="text-gray-500">By owner</span> : formatRs(r.paid)}
            </td>
            <td className={number}>
              {r.due > 0 ? (
                <span
                  className={`inline-block rounded px-1.5 py-0.5 font-bold ${
                    r.status === "unpaid" ? "bg-red-600 text-white" : "bg-amber-400 text-gray-900"
                  }`}
                >
                  {formatRs(r.due)}
                </span>
              ) : (
                <span className="text-gray-400">-</span>
              )}
            </td>
            {showCommission && (
              <td className={number}>
                {r.commission > 0 ? formatRs(r.commission) : <span className="text-gray-500">Not charged</span>}
              </td>
            )}
            <td className={cell}>
              <span className={`inline-block rounded border px-1.5 py-0.5 font-semibold ${BADGE[r.status]}`}>
                {HIRE_STATUS_LABEL[r.status]}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr data-testid="hire-total" className="border-t-2 border-gray-400 bg-gray-50 font-bold">
          <td className={`${cell} border-l-4 border-l-transparent`} colSpan={5}>
            Total · {t.hires} {t.hires === 1 ? "hire" : "hires"}
          </td>
          <td className={number}>{some(t.extraKm, `+${km(t.extraKm)}`)}</td>
          <td className={number}>{km(t.km)}</td>
          <td />
          <td className={number}>{some(t.extraHours, `+${t.extraHours} h`)}</td>
          <td />
          <td className={number}>{formatRs(t.basePrice)}</td>
          <td className={number}>{some(t.extraKmCharge, formatRs(t.extraKmCharge))}</td>
          <td className={number}>{some(t.extraHourCharge, formatRs(t.extraHourCharge))}</td>
          <td className={number}>{formatRs(t.fare)}</td>
          <td className={number}>{formatRs(t.paid)}</td>
          <td className={`${number} ${t.due > 0 ? "text-red-700" : ""}`}>{formatRs(t.due)}</td>
          {showCommission && <td className={number}>{formatRs(t.commission)}</td>}
          <td />
        </tr>
      </tfoot>
    </table>
  );
}

export function BreakdownTable({
 title,
 nameHeading,
 othersHeading,
 lines,
 wallets,
 onSelect,
}: {
 title: string;
 nameHeading: string;
 othersHeading: string;
 lines: BreakdownLine[];
 /** Outside owners: current wallet balance by owner ID. Switches to commission columns. */
 wallets?: Map<string, number>;
 onSelect?: (key: string) => void;
}) {
 const headings = wallets
 ? ["Distance", "Gross fare", "20% commission", "Owner keeps", "Wallet now"]
 : ["Distance", "Total fare", "Paid", "Pending"];
 return (
 <div data-testid="breakdown" className="rounded-lg border border-gray-300 bg-white">
 <h3 className="border-b border-gray-200 px-3 py-2 text-xs font-bold text-gray-900">{title}</h3>
 <div className="overflow-x-auto">
 <table className="w-full text-xs text-gray-900">
 <thead>
 <tr className="text-left text-gray-600">
 <th className="px-3 py-2 font-semibold">{nameHeading}</th>
 <th className="px-3 py-2 font-semibold">Hires</th>
 <th className="px-3 py-2 font-semibold">{othersHeading}</th>
 {headings.map((h) => (
 <th key={h} className="px-3 py-2 text-right font-semibold whitespace-nowrap">{h}</th>
 ))}
 </tr>
 </thead>
 <tbody className="divide-y divide-gray-100">
 {lines.map((line) => {
 const balance = wallets?.get(line.key);
 return (
 <tr key={line.key || "none"} data-key={line.key}>
 <td className="px-3 py-2 font-semibold">
 {onSelect && line.key ? (
 <button
 type="button"
 onClick={() => onSelect(line.key)}
 className="cursor-pointer text-left underline decoration-gray-300 underline-offset-2"
 >
 {line.label}
 </button>
 ) : (
 line.label
 )}
 </td>
 <td className="px-3 py-2 whitespace-nowrap tabular-nums">
 {line.hires}
 {line.pending > 0 && <span className="ml-1 text-red-700">({line.pending} pending)</span>}
 </td>
 <td className="px-3 py-2">{line.others.join(", ") || "-"}</td>
 <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{km(line.km)}</td>
 <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{formatRs(line.fare)}</td>
 {wallets ? (
 <>
 <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{formatRs(line.commission)}</td>
 <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
 {formatRs(line.fare - line.commission)}
 </td>
 <td
 className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${(balance || 0) < 0 ? "font-bold text-red-700" : ""}`}
 >
 {balance === undefined ? "-" : formatRs(balance)}
 </td>
 </>
 ) : (
 <>
 <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{formatRs(line.paid)}</td>
 <td
 className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${line.due > 0 ? "font-bold text-red-700" : ""}`}
                      >
                        {formatRs(line.due)}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
