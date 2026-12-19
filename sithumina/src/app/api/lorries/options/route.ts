import { NextResponse } from "next/server";
import { authorize, deniedResponse } from "@/lib/auth/server";
import { listDriverVehicleOptions } from "@/lib/vehicle-live";

export async function GET() {
  const auth = await authorize("driver", "admin");
  if (!auth.ok) return deniedResponse(auth.denied);
  try {
    const vehicles = await listDriverVehicleOptions(auth.session.driverId);
    return NextResponse.json(
      { success: true, vehicles },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Failed to list driver vehicle options:", err);
    return NextResponse.json(
      { success: false, error: "Could not load available lorries." },
      { status: 500 }
    );
  }
}
