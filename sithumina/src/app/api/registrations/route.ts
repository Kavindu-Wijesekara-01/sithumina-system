import { authorize, deniedResponse, driverOwnsBooking, driverOwnsVehicle, getSession, FORBIDDEN } from "@/lib/auth/server";
import { NextResponse } from "next/server";
import {
  getAllStoredRegistrations,
  updateRegistrationStatusInStore,
} from "@/lib/server-store";
import { db } from "@/lib/fs-server";
import { OwnerError, approveOwnerRegistration } from "@/lib/outside-owners";
import { collection, getDocs, doc, setDoc } from "@/lib/fs-server";

export async function GET() {
  const auth = await authorize("admin");
  if (!auth.ok) return deniedResponse(auth.denied);
  try {
    const colRef = collection(db, "vehicle_registrations");
    const snap = await getDocs(colRef);
    const registrations = snap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
    return NextResponse.json({ success: true, registrations });
  } catch {
    return NextResponse.json({ success: true, registrations: [] });
  }
}

export async function PATCH(request: Request) {
  const auth = await authorize("admin");
  if (!auth.ok) return deniedResponse(auth.denied);
  try {
    const body = await request.json();
    const { id, status } = body;

    if (!id || !status) {
      return NextResponse.json(
        { success: false, error: "Registration ID and status are required." },
        { status: 400 }
      );
    }

    if (status === "approved") {
      try {
        const { employee } = await approveOwnerRegistration(id);
        await updateRegistrationStatusInStore(id, status);
        return NextResponse.json({
          success: true,
          registration: { id, status, outsideEmployeeId: employee.id },
        });
      } catch (e) {
        console.error("Registration approval failed:", e);
        return NextResponse.json(
          { success: false, error: e instanceof OwnerError ? e.message : "Failed to approve registration." },
          { status: e instanceof OwnerError ? 409 : 500 }
        );
      }
    }

    const updated = await updateRegistrationStatusInStore(id, status);

    // Sync status to Firestore
    try {
      const docRef = doc(db, "vehicle_registrations", id);
      await setDoc(
        docRef,
        {
          status,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
    } catch (e) {
      console.warn("Firestore sync notice for registration PATCH:", e);
    }

    return NextResponse.json({ success: true, registration: updated || { id, status } });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to update registration";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
