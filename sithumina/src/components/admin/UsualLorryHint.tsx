"use client";

/**
 * A rider's own lorry is only a suggestion. The office may give them any lorry
 * for a booking; this notes what they usually drive and offers it in one tap.
 */
import React from "react";

interface RiderLike {
  driverId: string;
  name: string;
  plate?: string;
  isOutsideDriver?: boolean;
}

const normal = (plate?: string) => String(plate || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const isRealPlate = (plate?: string) => Boolean(normal(plate)) && !/^WPR|^WPLKXXXX/.test(normal(plate));

/** Company riders, plus the one already chosen if they are not in that list. */
export function companyRiders<T extends RiderLike>(drivers: T[], currentName?: string): T[] {
  const company = drivers.filter((d) => !d.isOutsideDriver);
  const current = currentName ? drivers.find((d) => d.name === currentName) : undefined;
  return current && !company.includes(current) ? [current, ...company] : company;
}

/** The lorry a rider usually drives, if it is a real one. */
export function usualLorryOf(drivers: RiderLike[], driverId?: string, driverName?: string): string {
  const rider = drivers.find((d) => (driverId && d.driverId === driverId) || (driverName && d.name === driverName));
  return rider && isRealPlate(rider.plate) ? String(rider.plate) : "";
}

export function UsualLorryHint({
  drivers,
  driverId,
  driverName,
  plate,
  onUse,
}: {
  drivers: RiderLike[];
  driverId?: string;
  driverName?: string;
  plate?: string;
  onUse: (plate: string) => void;
}) {
  const usual = usualLorryOf(drivers, driverId, driverName);
  if (!usual) return null;
  const same = normal(usual) === normal(plate);
  return (
    <p className="m-0 mt-1 text-xs text-gray-600" data-usual-lorry={usual}>
      {same ? (
        <>Usual lorry of this rider: <b className="font-mono">{usual}</b></>
      ) : (
        <>
          Usually drives <b className="font-mono">{usual}</b>. This booking uses {plate ? <b className="font-mono">{plate}</b> : "another lorry"}.{" "}
          <button type="button" onClick={() => onUse(usual)} className="font-bold underline cursor-pointer bg-transparent border-0 p-0 text-gray-900">
            Use {usual}
          </button>
        </>
      )}
    </p>
  );
}
