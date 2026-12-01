import { authorize, deniedResponse, driverVehiclePayload, FORBIDDEN, type Session } from "@/lib/auth/server";
import { NextResponse } from "next/server";
import { readVehicleSpace, setVehicleSpace } from "@/lib/vehicle-space";
import { forgetLiveLorries } from "@/lib/public-fleet";

type Context = { params: Promise<{ id: string }> };

/** The vehicle number, if this user may speak for it. */
async function vehicleFor(session: Session, id: string): Promise<string | null> {
  const plate = id.replace(/^lorry-/i, "").trim().toUpperCase();
  if (!plate) return null;
  return (await driverVehiclePayload(session, { plate })) ? plate : null;
}

/** Whether this lorry can take more cargo. */
export async function GET(_request: Request, { params }: Context) {
  const auth = await authorize("admin", "driver");
  if (!auth.ok) return deniedResponse(auth.denied);
  const plate = await vehicleFor(auth.session, (await params).id);
  if (!plate) return deniedResponse(FORBIDDEN);
  const space = await readVehicleSpace(plate);
  return NextResponse.json({
    success: true,
    hasAvailableSpace: space ? space.hasAvailableSpace : null,
    spaceNotes: space?.spaceNotes || "",
  });
}

export async function POST(request: Request, { params }: Context) {
  const auth = await authorize("admin", "driver");
  if (!auth.ok) return deniedResponse(auth.denied);
  const plate = await vehicleFor(auth.session, (await params).id);
  if (!plate) return deniedResponse(FORBIDDEN);
  try {
    const body = await request.json();
    if (typeof body.hasAvailableSpace !== "boolean") {
      return NextResponse.json({ success: false, error: "Say whether space is available." }, { status: 400 });
    }
    const space = await setVehicleSpace(plate, {
      hasAvailableSpace: body.hasAvailableSpace,
      spaceNotes: typeof body.spaceNotes === "string" ? body.spaceNotes : undefined,
      updatedBy: auth.session.role === "admin" ? "admin" : "driver",
    });
    forgetLiveLorries();
    return NextResponse.json({ success: true, ...space });
  } catch (err) {
    console.error("Cargo space update failed:", err);
    return NextResponse.json({ success: false, error: "Cargo space could not be saved." }, { status: 500 });
  }
}
