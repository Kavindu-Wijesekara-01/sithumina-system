import { NextResponse } from "next/server";
import { authorize, deniedResponse } from "@/lib/auth/server";
import { claimLiveVehicle, LiveVehicleError } from "@/lib/vehicle-live";

/**
 * Lock a lorry to the signed-in rider before broadcasting live so two riders
 * cannot go live with the same lorry at the same time.
 */
export async function POST(request: Request) {
  const auth = await authorize("driver");
  if (!auth.ok) return deniedResponse(auth.denied);
  try {
    const body = await request.json().catch(() => ({}));
    const plate = String(body?.plate || "").trim();
    const mode =
      body?.mode === "standby" || body?.mode === "trip" ? body.mode : "gps";
    const claimed = await claimLiveVehicle(auth.session.driverId, plate, mode);
    return NextResponse.json({ success: true, ...claimed });
  } catch (err) {
    if (err instanceof LiveVehicleError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("Claim live vehicle failed:", err);
    return NextResponse.json(
      { success: false, error: "Could not lock this lorry for live use. Please retry." },
      { status: 500 }
    );
  }
}
