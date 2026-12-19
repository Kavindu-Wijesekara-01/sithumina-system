import { authorize, deniedResponse, driverVehiclePayload, FORBIDDEN } from "@/lib/auth/server";
import { NextResponse } from "next/server";
import { updateLorryGpsInStore } from "@/lib/server-store";
import { db } from "@/lib/fs-server";
import { doc, setDoc } from "@/lib/fs-server";
import { forgetLiveLorries } from "@/lib/public-fleet";
import { canDriverOperateVehicle } from "@/lib/vehicle-live";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authorize("admin", "driver");
  if (!auth.ok) return deniedResponse(auth.denied);
  const { id } = await params;
  if (auth.session.role === "driver") {
    const check = await canDriverOperateVehicle(auth.session.driverId, id);
    if (!check.allowed) {
      return NextResponse.json(
        { success: false, error: check.reason },
        { status: check.conflict ? 409 : 403 }
      );
    }
  }
  try {
    const raw = await request.json();
    const body = await driverVehiclePayload(auth.session, raw);
    if (!body) return deniedResponse(FORBIDDEN);
    const { lat, lng, heading = 0, speedKmH = 0 } = body;

    if (lat === undefined || lng === undefined) {
      return NextResponse.json(
        { success: false, error: "Latitude and longitude are required" },
        { status: 400 }
      );
    }

    const updated = await updateLorryGpsInStore(
      id,
      Number(lat),
      Number(lng),
      Number(heading) || 0,
      Number(speedKmH) || 0,
      body
    );

    try {
      const safeDocId = (updated.id || "").toString().trim().replace(/\//g, "-");
      const rawLiveKey = (updated.plate || updated.id || id).toString().toLowerCase().replace(/[^a-z0-9]/g, "");
      const liveKey = rawLiveKey || (safeDocId.replace(/^lorry-/i, "") || "");
      const fsPayload = {
        ...updated,
        isLive: true,
        isOnline: true,
        beatAt: Date.now(),
        updatedAt: Date.now(),
      };
      if (liveKey && !liveKey.includes("/")) {
        await setDoc(doc(db, "lorries_live", liveKey), fsPayload, { merge: true });
      }
      if (safeDocId && safeDocId !== "lorry-" && !safeDocId.includes("/")) {
        await setDoc(doc(db, "lorries", safeDocId), fsPayload, { merge: true });
      }
    } catch (e) {
      console.warn("Firestore sync notice for lorry location POST:", e);
    }
    forgetLiveLorries();

    return NextResponse.json({ success: true, lorry: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to update location";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
