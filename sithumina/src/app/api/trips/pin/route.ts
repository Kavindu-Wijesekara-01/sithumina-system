/** Driver App: the rider pins the exact pickup or drop-off of their own job on the map. */
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { authorize, deniedResponse } from "@/lib/auth/server";
import { PinError, saveTripPin } from "@/lib/trip-pins";

export async function POST(request: Request) {
  const auth = await authorize("driver", "admin");
  if (!auth.ok) return deniedResponse(auth.denied);
  try {
    const body = await request.json();
    const saved = await saveTripPin(
      { dispatchId: body?.dispatchId, end: body?.end, lat: body?.lat, lng: body?.lng, label: body?.label },
      auth.session.role === "driver" ? auth.session.driverId : null
    );
    try {
      revalidatePath("/admin");
    } catch {
      // Best-effort only
    }
    return NextResponse.json({ success: true, ...saved });
  } catch (error: unknown) {
    if (error instanceof PinError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 409 });
    }
    console.error("Trip pin failed:", error);
    return NextResponse.json({ success: false, error: "Could not save the pin. Please retry." }, { status: 500 });
  }
}
