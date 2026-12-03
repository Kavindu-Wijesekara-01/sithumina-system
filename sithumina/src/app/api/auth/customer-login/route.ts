import { NextResponse, type NextRequest } from "next/server";
import { CustomerLoginError, signInCustomer } from "@/lib/auth/customer-login";

/** Exchange a phone number for a Firebase custom token. No password: see lib/auth/customer-login.ts. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ success: false, error: "Cross-site request refused." }, { status: 403 });
  }
  try {
    const body = await request.json().catch(() => null);
    const result = await signInCustomer({
      phone: String(body?.phone || ""),
      address: request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown",
    });
    const response = NextResponse.json({ success: true, token: result.token, phone: result.phone });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    if (error instanceof CustomerLoginError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    }
    console.error("Customer sign-in failed:", error);
    return NextResponse.json({ success: false, error: "Sign-in failed. Please try again." }, { status: 500 });
  }
}
