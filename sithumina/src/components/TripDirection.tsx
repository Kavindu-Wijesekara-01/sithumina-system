/** The trip type label shown on bookings, and the selector used in booking forms. */
import { TRIP_DIRECTIONS, TRIP_DIRECTION_LABEL, tripDirectionOf, type TripDirection } from "@/lib/trip-direction";

export function TripDirectionBadge({ value, className = "" }: { value: unknown; className?: string }) {
  const direction = tripDirectionOf(value);
  return (
    <span
      data-trip-direction={direction}
      className={`inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-semibold ${
        direction === "up_and_down"
          ? "border-indigo-300 bg-indigo-50 text-indigo-900"
          : "border-gray-300 bg-white text-gray-700"
      } ${className}`}
    >
      {TRIP_DIRECTION_LABEL[direction]}
    </span>
  );
}

const SINHALA: Record<TripDirection, string> = {
  one_way: "එක් පැත්තකට",
  up_and_down: "යාම සහ ඒම",
};

export function TripDirectionSelect({
  value,
  onChange,
  name,
  locale = "en",
}: {
  value: TripDirection;
  onChange: (value: TripDirection) => void;
  /** Radio group name, unique per form. */
  name: string;
  locale?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-bold text-gray-800">
        {locale === "en" ? "Trip Type" : "ගමන් වර්ගය"}
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {TRIP_DIRECTIONS.map((direction) => {
          const selected = value === direction;
          return (
            <label
              key={direction}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[14px] border px-3 py-2.5 text-center text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500 ${
                selected
                  ? "border-[#1D1B16] bg-[#1D1B16] text-white"
                  : "border-gray-300 bg-white text-gray-900 hover:bg-gray-100"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={direction}
                checked={selected}
                onChange={() => onChange(direction)}
                className="sr-only"
              />
              <span>{TRIP_DIRECTION_LABEL[direction]}</span>
              {locale !== "en" && <span className="text-xs font-normal">{SINHALA[direction]}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
