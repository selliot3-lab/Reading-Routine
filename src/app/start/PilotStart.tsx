"use client";

import { useEffect, useState } from "react";

/**
 * Owner pilot signup. Adult only: contact, plan and billing location. No child details and no
 * reading check here. Those come after the trial is confirmed, from the account.
 * Prices are fixed in Canadian dollars. Quebec is excluded.
 */
const REGIONS: { code: string; label: string }[] = [
  { code: "AB", label: "Alberta" },
  { code: "BC", label: "British Columbia" },
  { code: "MB", label: "Manitoba" },
  { code: "NB", label: "New Brunswick" },
  { code: "NL", label: "Newfoundland and Labrador" },
  { code: "NS", label: "Nova Scotia" },
  { code: "NT", label: "Northwest Territories" },
  { code: "NU", label: "Nunavut" },
  { code: "ON", label: "Ontario" },
  { code: "PE", label: "Prince Edward Island" },
  { code: "SK", label: "Saskatchewan" },
  { code: "YT", label: "Yukon" },
];

const PLANS = {
  monthly: { label: "Monthly", price: "CA$10 a month", renewal: "charged CA$10 every month" },
  annual: { label: "Annual", price: "CA$100 a year", renewal: "charged CA$100 once a year (a saving of CA$20 on monthly)" },
} as const;

export function PilotStart() {
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [plan, setPlan] = useState<keyof typeof PLANS>("monthly");
  const [region, setRegion] = useState("");
  const [consent, setConsent] = useState(false);
  const [timezone, setTimezone] = useState("America/Toronto");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) setTimezone(tz);
  }, []);

  // The first charge is the day the 14-day trial ends. Shown so the parent can see it before paying.
  const firstCharge = new Date(Date.now() + 14 * 86_400_000).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Please enter a valid email address.");
    if (!region) return setError("Please choose the province or territory for billing.");
    if (!consent) return setError("Please agree to the terms and privacy policy to continue.");
    setBusy(true);
    try {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          firstName,
          deliveryTime: "18:00",
          timezone,
          country: "CA",
          consent: true,
          plan,
          billing: { country: "CA", region },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
      window.location.href = data.redirect;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <h1 className="script" style={{ fontSize: 44, textAlign: "center" }}>
        Start your free trial
      </h1>
      <p className="muted" style={{ textAlign: "center" }}>
        Adults only: you&apos;ll add your child after your trial is confirmed.
      </p>

      <form onSubmit={submit} noValidate>
        <fieldset style={{ border: "none", padding: 0, margin: "0 0 16px" }}>
          <legend style={{ fontWeight: 700, marginBottom: 8 }}>Choose a plan</legend>
          {(Object.keys(PLANS) as (keyof typeof PLANS)[]).map((key) => (
            <label key={key} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontWeight: 400, marginBottom: 8 }}>
              <input type="radio" name="plan" value={key} checked={plan === key} onChange={() => setPlan(key)} style={{ marginTop: 4 }} />
              <span>
                <strong>{PLANS[key].label}: {PLANS[key].price}</strong>
                <br />
                <span className="small muted">14 days free, then {PLANS[key].renewal} until you cancel. Prices in Canadian dollars (CAD).</span>
              </span>
            </label>
          ))}
        </fieldset>

        <p className="small" role="note" style={{ background: "#fffdf8", padding: 12, border: "1px solid var(--ink)" }}>
          Your trial is free for 14 days and renews automatically. The first charge is on <strong>{firstCharge}</strong> unless you
          cancel before then. You can cancel any time from your account.
        </p>

        <div className="field">
          <label htmlFor="email">Your email</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="pname">Your first name (optional)</label>
          <input id="pname" type="text" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="region">Province or territory (for billing)</label>
          <select id="region" value={region} onChange={(e) => setRegion(e.target.value)} required>
            <option value="">Choose</option>
            {REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontWeight: 400, marginBottom: 16 }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2 }} />
          <span>I am an adult and agree to the terms and privacy policy.</span>
        </label>

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Opening secure checkout…" : "Continue to secure checkout"}
        </button>
      </form>
    </div>
  );
}
