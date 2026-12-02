import { authorize, deniedResponse } from "@/lib/auth/server";
import { NextResponse } from "next/server";
import { takeDriverOffline } from "@/lib/vehicle-live";
import { forgetLiveLorries } from "@/lib/public-fleet";

/**
 * A signed-in driver takes their lorry off the live map: one plate, or every
 * lorry of theirs when signing out. Safe to repeat.
 */
export async function POST(request: Request) {
  const auth = await authorize("driver");
  if (!auth.ok) return deniedResponse(auth.denied);
  try {
    const body = await request.json().catch(() => ({}));
    const plate = body?.everything === true ? undefined : typeof body?.plate === "string" ? body.plate : undefined;
    const cleared = await takeDriverOffline(auth.session.driverId, plate);
    forgetLiveLorries();
    return NextResponse.json({ success: true, cleared });
  } catch (err) {
    console.error("Going offline failed:", err);
    return NextResponse.json({ success: false, error: "Could not go offline. Please retry." }, { status: 500 });
  }
}
