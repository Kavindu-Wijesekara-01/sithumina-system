import type { ReactNode } from "react";

const TONES = {
  paid: "border-green-300 bg-green-100 text-green-800",
  due: "border-orange-300 bg-orange-100 text-orange-800",
  none: "border-gray-300 bg-white text-gray-700",
};

/** One booking on one line, with its buttons in the two bottom corners. */
export default function BookingRow({ id, customer, phone, from, to, amount, rider, payment, paymentTone, open, onToggle, onNumber, actions }: {
  id: string;
  customer: string;
  phone: string;
  from: string;
  to: string;
  amount: string;
  rider: string;
  payment: string;
  paymentTone: "paid" | "due" | "none";
  open: boolean;
  onToggle: () => void;
  onNumber: () => void;
  actions: ReactNode;
}) {
  return (
    <div data-testid="booking-row" className="@container text-sm text-gray-900">
      {/* One line where the list is wide enough, else two; names are never cut short */}
      <div className="grid grid-cols-2 items-center gap-x-4 gap-y-1 border-b border-gray-200 bg-gray-100 px-4 py-2.5 @xl:grid-cols-[6.5rem_minmax(0,1.5fr)_minmax(0,1fr)_9.5rem] @5xl:grid-cols-[6.5rem_minmax(0,1.2fr)_6.5rem_minmax(0,1.8fr)_6.5rem_minmax(0,1.1fr)_9.5rem]">
        <button type="button" onClick={onNumber} className="cursor-pointer text-left font-mono font-semibold underline decoration-gray-300 underline-offset-2">{id}</button>
        <span className="font-semibold break-words">{customer}</span>
        <span className="tabular-nums">{phone}</span>
        <span className="break-words @xl:order-3 @5xl:order-none">{from} → {to}</span>
        <span className="font-semibold whitespace-nowrap tabular-nums @xl:order-2 @5xl:order-none @5xl:text-right">{amount}</span>
        <span className="break-words @xl:order-4 @xl:col-span-2 @5xl:order-none @5xl:col-span-1">{rider}</span>
        <span className="@xl:order-1 @xl:text-right @5xl:order-none">
          <span className={`inline-block rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums ${TONES[paymentTone]}`}>{payment}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <RowButton onClick={onToggle} expanded={open}>{open ? "Hide Details" : "View Details"}</RowButton>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>
    </div>
  );
}

export function RowButton({ children, onClick, expanded, disabled, primary }: {
  children: ReactNode;
  onClick: () => void;
  expanded?: boolean;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
      className={`cursor-pointer rounded-md border px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${
        primary ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-900 hover:bg-gray-50"
      }`}
    >
      {children}
    </button>
  );
}
