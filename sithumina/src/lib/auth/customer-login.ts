/**
 * Sign-in for customers with their phone number alone. No password and no SMS.
 *
 * A phone number is not a secret, so this shows a customer their own bookings to
 * anyone who types the number. That is the choice made for customers; the Admin
 * and Driver sign-ins are unchanged. What limits abuse here:
 *  - only a number that already has a customer record or a booking can sign in;
 *  - attempts are limited per network address (login_limits, server only);
 *  - the account holds only the customer role and that one number, so it can
 *    read that number's bookings and nothing else.
 *
 * Not a "use server" module: the route applies its own origin check.
 */
import { createHash } from "node:crypto";
import { adminAuth } from "@/lib/firebase-admin";
import { collection, db, doc, getDoc, getDocs, query, runTransaction, setDoc, where } from "@/lib/fs-server";
import { loginEmail, phoneDigits } from "@/lib/auth/identity";
import { getCanonicalCustomerId, normalizePhoneNumber } from "@/lib/phone-utils";

const LIMITS = "login_limits";
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 30;

export class CustomerLoginError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

async function takeAttempt(address: string): Promise<void> {
  const ref = doc(db, LIMITS, hash(`customer:${address}`));
  await runTransaction(db, async (tx) => {
    const now = Date.now();
    const current = (await tx.get(ref)).data();
    const fresh = !current || now - Number(current.since) >= WINDOW_MS;
    const count = fresh ? 0 : Number(current.count) || 0;
    if (count >= MAX_ATTEMPTS) {
      throw new CustomerLoginError("Too many attempts. Wait 15 minutes and try again.", 429);
    }
    tx.set(ref, { since: fresh ? now : Number(current!.since), count: count + 1 });
  });
}

/** Every way an older booking may have written the same number. */
function spellings(nine: string): string[] {
  return [`0${nine}`, nine, `94${nine}`, `+94${nine}`, `0094${nine}`, `+94 ${nine}`, `0${nine.slice(0, 2)} ${nine.slice(2)}`];
}

/**
 * Bookings saved with the number written another way are rewritten to the
 * standard form, so that this customer's account (and the database rules) find them.
 */
async function adoptEarlierBookings(canonical: string, nine: string): Promise<number> {
  let found = 0;
  for (const spelling of spellings(nine)) {
    if (spelling === canonical) continue;
    const snap = await getDocs(query(collection(db, "bookings"), where("customerPhone", "==", spelling)));
    for (const d of snap.docs) {
      await setDoc(doc(db, "bookings", d.id), { customerPhone: canonical, updatedAt: Date.now() }, { merge: true });
      found += 1;
    }
  }
  return found;
}

export async function signInCustomer(input: { phone: string; address: string }): Promise<{ token: string; phone: string }> {
  const nine = phoneDigits(input.phone);
  if (!/^\d{9}$/.test(nine)) {
    throw new CustomerLoginError("Enter your mobile number, for example 0771234567.", 400);
  }
  await takeAttempt(input.address);

  const canonical = normalizePhoneNumber(`0${nine}`);
  await adoptEarlierBookings(canonical, nine);

  const [profile, history] = await Promise.all([
    getDoc(doc(db, "users", getCanonicalCustomerId(canonical))),
    getDocs(query(collection(db, "bookings"), where("customerPhone", "==", canonical))),
  ]);
  const bookings = history.docs.filter((d) => d.data().customerArchived !== true);
  if (!profile.exists() && bookings.length === 0) {
    throw new CustomerLoginError("No bookings were found for this number. Book a lorry first, then come back here.", 404);
  }

  const name =
    String(profile.data()?.name || "") ||
    String(bookings.find((d) => d.data().customerName)?.data().customerName || "") ||
    "Customer";

  const auth = adminAuth();
  const email = loginEmail(canonical);
  let user = await auth.getUserByEmail(email).catch((e) => {
    if ((e as { code?: string }).code === "auth/user-not-found") return null;
    throw e;
  });
  const role = user?.customClaims?.role;
  if (role && role !== "customer") throw new CustomerLoginError("This number cannot be used to sign in here.", 403);
  if (user?.disabled) await auth.updateUser(user.uid, { disabled: false });
  if (!user) {
    try {
      user = await auth.createUser({ email, displayName: name });
    } catch (e) {
      // Two sign-ins at once
      if ((e as { code?: string }).code !== "auth/email-already-exists") throw e;
      user = await auth.getUserByEmail(email);
    }
  }
  if (user.customClaims?.role !== "customer" || user.customClaims?.customerPhone !== canonical) {
    await auth.setCustomUserClaims(user.uid, { role: "customer", customerPhone: canonical });
  }
  const token = await auth.createCustomToken(user.uid);
  return { token, phone: canonical };
}
