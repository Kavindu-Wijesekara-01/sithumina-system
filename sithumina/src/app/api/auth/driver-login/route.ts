import { NextResponse, type NextRequest } from "next/server";
import { LoginError, signInDriver, type DevicePlatform } from "@/lib/auth/driver-login";

/** Browsers keep a copy of the device key that scripts cannot read or lose. */
const DEVICE_COOKIE = "__device";
const COOKIE_AGE = 400 * 24 * 60 * 60;

/**
 * Exchange a Driver ID for a Firebase custom token. No password: see
 * lib/auth/driver-login.ts for the device lock that protects the account.
 */
export async function POST(request: NextRequest) {
  // Only our own pages and the app (which sends no Origin) may call this
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ success: false, error: "Cross-site request refused." }, { status: 403 });
  }
  try {
    const body = await request.json().catch(() => null);
    const platform: DevicePlatform = body?.platform === "android" || body?.platform === "ios" ? body.platform : "web";
    const cookie = platform === "web" ? request.cookies.get(DEVICE_COOKIE)?.value : undefined;
    const result = await signInDriver({
      driverId: String(body?.driverId || ""),
      keys: [body?.deviceKey, cookie].filter(Boolean) as string[],
      platform,
      // Set by the hosting platform from the real connection
      address: request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown",
    });
    const response = NextResponse.json({ success: true, token: result.token, driverId: result.driverId });
    response.headers.set("Cache-Control", "no-store");
    if (platform === "web") {
      response.cookies.set(DEVICE_COOKIE, result.key, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/api/auth/driver-login",
        maxAge: COOKIE_AGE,
      });
    }
    return response;
  } catch (error) {
    if (error instanceof LoginError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    }
    console.error("Driver sign-in failed:", error);
    return NextResponse.json({ success: false, error: "Sign-in failed. Please try again." }, { status: 500 });
  }
}
