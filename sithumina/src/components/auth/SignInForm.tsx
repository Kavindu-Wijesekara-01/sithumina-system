"use client";

import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { registerCustomerAccountAction } from "@/actions/accounts";
import { MIN_PASSWORD_LENGTH, type Role } from "@/lib/auth/identity";

const COPY: Record<Role, { title: string; id: string; help: string }> = {
  admin: { title: "Admin sign in", id: "Admin ID", help: "Head Office staff only." },
  driver: { title: "Driver and vehicle owner sign in", id: "Driver ID", help: "Enter the ID the office gave you. No password is needed." },
  customer: { title: "Find your bookings", id: "Phone number", help: "" },
};

/** Customers read this form in their own language; staff forms are in English. */
const CUSTOMER_SI = { title: "ඔබේ වෙන්කිරීම් බලන්න", id: "දුරකථන අංකය", help: "" };

const field = "ui-field";

export default function SignInForm({ role }: { role: Role }) {
  const { profile, signIn, signInCustomer, signInDriver, logout, loading } = useAuth();
  // Riders and owners sign in with their ID alone
  const idOnly = role === "driver";
  // Customers sign in with their phone number alone
  const phoneOnly = role === "customer";
  const [register, setRegister] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [proof, setProof] = useState("");
  const [needsProof, setNeedsProof] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { locale } = useLanguage();
  const si = phoneOnly && locale === "si";
  const copy = si ? CUSTOMER_SI : COPY[role];

  if (loading) return <p className="p-8 text-center text-sm text-gray-500">Checking your sign-in...</p>;

  if (profile && profile.role !== role) {
    return (
      <div className="mx-auto w-full max-w-sm ui-card p-6 text-center">
        <p className="text-sm text-gray-700">
          {si
            ? `ඔබ දැනට ${profile.name} ලෙස ඇතුළු වී ඇත. වෙනත් ගිණුමක් සඳහා ඉවත් වන්න.`
            : `You are signed in as ${profile.name} (${profile.role}). Sign out to use a different account.`}
        </p>
        <button type="button" onClick={logout} className="ui-btn-dark mt-4">
          {si ? "ඉවත් වන්න" : "Sign out"}
        </button>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (register && !phoneOnly) {
        const created = await registerCustomerAccountAction({ phone: identifier, password, name, proof });
        if (!created.success) {
          if (created.code === "PROOF_REQUIRED") setNeedsProof(true);
          setError(created.error);
          return;
        }
      }
      const result = phoneOnly
        ? await signInCustomer(identifier)
        : idOnly
          ? await signInDriver(identifier)
          : await signIn(identifier, password);
      if (!result.ok) setError(result.error || "Could not sign in.");
    } catch {
      setError("No connection. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={`mx-auto w-full ui-card p-6 flex flex-col gap-4 ${phoneOnly ? "max-w-md" : "max-w-sm"}`}>
      <div>
        <h2 className="ui-title">{register && !phoneOnly ? "Create your account" : copy.title}</h2>
        {copy.help && <p className="mt-1 text-sm text-gray-500">{copy.help}</p>}
      </div>
      {register && !phoneOnly && (
        <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-800">
          Name
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
        </label>
      )}
      <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-800">
        {copy.id}
        <input
          className={field}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          autoComplete={phoneOnly ? "tel" : "username"}
          inputMode={role === "customer" ? "tel" : "text"}
          // IDs are case sensitive, so phones must not change what is typed
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
        {role !== "customer" && (
          <span className="text-xs text-gray-500">
            Type the ID exactly as issued{role === "driver" ? ", for example r001 or d001" : ""}. Capital letters matter.
          </span>
        )}
      </label>
      {!idOnly && !phoneOnly && (
        <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-800">
          Password
          <input
            className={field}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={register ? "new-password" : "current-password"}
            minLength={register ? MIN_PASSWORD_LENGTH : undefined}
            required
          />
          {register && <span className="text-xs text-gray-500">At least {MIN_PASSWORD_LENGTH} characters.</span>}
        </label>
      )}
      {register && !phoneOnly && needsProof && (
        <label className="flex flex-col gap-1.5 text-sm font-medium text-gray-800">
          NIC used on your bookings (or a booking ID if you never gave one)
          <input className={field} value={proof} onChange={(e) => setProof(e.target.value)} required />
        </label>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={phoneOnly ? "ui-btn" : "ui-btn-dark"}>
        {busy ? "..." : register && !phoneOnly ? "Create account" : phoneOnly ? (si ? "බලන්න" : "Show my bookings") : "Sign in"}
      </button>
      {role === "customer" && !phoneOnly && (
        <button
          type="button"
          onClick={() => { setRegister(!register); setError(""); setNeedsProof(false); }}
          className="text-sm text-gray-600 underline cursor-pointer"
        >
          {register ? "I already have an account" : "Create an account"}
        </button>
      )}
    </form>
  );
}
