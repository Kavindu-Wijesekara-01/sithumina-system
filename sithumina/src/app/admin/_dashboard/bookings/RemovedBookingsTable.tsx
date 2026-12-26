import BookingLink from "@/components/admin/BookingLink";
import { formatRs } from "@/lib/commission";
import { todayYmd } from "@/lib/ledger";
import type { RemovedBooking } from "@/lib/removed-bookings";

/** Cancelled and deleted bookings with the reason. A customer's own list leaves out the customer. */
export default function RemovedBookingsTable({ rows, customer = true, link = true }: {
  rows: RemovedBooking[];
  customer?: boolean;
  link?: boolean;
}) {
  const headings = ["Booking", ...(customer ? ["Customer", "Phone"] : []), "Trip Date", "Route", "Amount", "Status", "Removed On", "Reason"];
  const cell = "px-3 py-2";
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-300 bg-white">
      <table data-testid="removed-bookings" className="w-full text-left text-xs text-gray-900">
        <thead className="bg-gray-50 text-gray-700">
          <tr>{headings.map((h) => <th key={h} className={`${cell} font-semibold whitespace-nowrap`}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {rows.map((r) => (
            <tr key={r.id} data-booking-card={link ? undefined : r.id} className="align-top">
              <td className={`${cell} whitespace-nowrap font-semibold`}>
                {link ? <BookingLink id={r.id} /> : <span className="font-mono">{r.id}</span>}
              </td>
              {customer && <td className={cell}>{r.customerName || "-"}</td>}
              {customer && <td className={`${cell} tabular-nums`}>{r.customerPhone || "-"}</td>}
              <td className={`${cell} whitespace-nowrap tabular-nums`}>{r.date || "-"}</td>
              <td className={cell}>{r.pickup || "-"} → {r.delivery || "-"}</td>
              <td className={`${cell} whitespace-nowrap tabular-nums`}>{r.amount ? formatRs(r.amount) : "-"}</td>
              <td className={`${cell} font-semibold`}>{r.kind}</td>
              <td className={`${cell} whitespace-nowrap tabular-nums`}>{r.at ? todayYmd(r.at) : "-"}</td>
              <td className={`${cell} min-w-[10rem] whitespace-pre-wrap`}>{r.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
