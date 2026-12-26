import type { ReactNode } from "react";

/** One booking on one line, with its buttons in the two bottom corners. */
export default function BookingRow({ id, customer, phone, from, to, amount, rider, payment, open, onToggle, onNumber, actions }: {
  id: string;
  customer: string;
  phone: string;
  from: string;
  to: string;
  amount: string;
  rider: string;
  payment: string;
  open: boolean;
  onToggle: () => void;
  onNumber: () => void;
  actions: ReactNode;
}) {
  return (
    <div data-testid="booking-row" className="px-4 py-3 text-sm text-gray-900">
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 lg:grid-cols-[6.5rem_minmax(0,1.2fr)_6.5rem_minmax(0,1.8fr)_6.5rem_minmax(0,1.1fr)_9.5rem] lg:items-center">
        <button type="button" onClick={onNumber} className="cursor-pointer text-left font-mono font-semibold underline decoration-gray-300 underline-offset-2">{id}</button>
        <span className="truncate font-semibold" title={customer}>{customer}</span>
        <span className="tabular-nums">{phone}</span>
        <span className="truncate" title={`${from} → ${to}`}>{from} → {to}</span>
        <span className="font-semibold whitespace-nowrap tabular-nums lg:text-right">{amount}</span>
        <span className="truncate" title={rider}>{rider}</span>
        <span className="font-semibold whitespace-nowrap tabular-nums lg:text-right">{payment}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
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
