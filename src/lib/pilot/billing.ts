/**
 * Owner-pilot billing location rules. Pure, so they run without Stripe or a database.
 *
 * Layered on top of Stripe's own country support, which blocks unsupported tax
 * countries for new Managed Payments transactions but does not exclude Quebec and
 * does not stop a later country change. This module is the gate we control.
 */

/** The only markets in the pilot. Everything else is refused, with no fallback. */
export const PILOT_MARKETS = ["CA", "US"] as const;
export type PilotMarket = (typeof PILOT_MARKETS)[number];

/** Canadian provinces and territories, excluding Quebec (QC), which is out of scope. */
export const CA_REGIONS_ALLOWED = ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "SK", "YT"] as const;

/** US states and the District of Columbia. */
export const US_REGIONS_ALLOWED = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME",
  "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI",
  "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY",
] as const;

export type BillingRefusal =
  | "market-not-in-pilot"
  | "billing-country-not-in-pilot"
  | "billing-country-mismatch"
  | "quebec-excluded"
  | "region-missing"
  | "region-not-recognised";

export type BillingCheck = { ok: true; market: PilotMarket } | { ok: false; reason: BillingRefusal };

const isPilotMarket = (c: string): c is PilotMarket => (PILOT_MARKETS as readonly string[]).includes(c);

/** Quebec in any common spelling or code. Checked before the code list, so it can never slip through. */
export function isQuebec(region: string): boolean {
  const r = region.trim().toUpperCase();
  return r === "QC" || r === "PQ" || /QU[EÉ]BEC/i.test(region);
}

/**
 * Validates the billing location the parent gave, and that it matches the country
 * chosen at signup. Refuses Quebec, unknown regions and any country outside the pilot.
 */
export function validatePilotBilling(opts: {
  signupCountry: string | null | undefined;
  billingCountry: string | null | undefined;
  billingRegion: string | null | undefined;
}): BillingCheck {
  const signup = (opts.signupCountry ?? "").trim().toUpperCase();
  const billing = (opts.billingCountry ?? "").trim().toUpperCase();
  if (!isPilotMarket(signup)) return { ok: false, reason: "market-not-in-pilot" };
  if (!isPilotMarket(billing)) return { ok: false, reason: "billing-country-not-in-pilot" };
  if (signup !== billing) return { ok: false, reason: "billing-country-mismatch" };

  const region = (opts.billingRegion ?? "").trim();
  if (!region) return { ok: false, reason: "region-missing" };
  if (billing === "CA") {
    if (isQuebec(region)) return { ok: false, reason: "quebec-excluded" };
    if (!(CA_REGIONS_ALLOWED as readonly string[]).includes(region.toUpperCase())) return { ok: false, reason: "region-not-recognised" };
  } else {
    if (!(US_REGIONS_ALLOWED as readonly string[]).includes(region.toUpperCase())) return { ok: false, reason: "region-not-recognised" };
  }
  return { ok: true, market: billing };
}

/** Reads the billing location Stripe reports on a completed Checkout Session. */
export function billingFromCheckoutSession(session: {
  customer_details?: { address?: { country?: string | null; state?: string | null } | null } | null;
}): { billingCountry: string | null; billingRegion: string | null } {
  const a = session.customer_details?.address;
  return { billingCountry: a?.country ?? null, billingRegion: a?.state ?? null };
}

/**
 * What to do when a parent's billing location changes after signup. Pure policy.
 * - same pilot market and valid region: keep.
 * - a move to Quebec or any non-pilot country: stop at the end of the current period,
 *   with cancellation shown in one click (the billing portal).
 * - a move between CA and US: hold for owner review, because the market changed.
 */
export type BillingChangeAction = "keep" | "stop-at-period-end" | "owner-review";
export function billingChangePolicy(signupCountry: string, newCountry: string | null, newRegion: string | null): BillingChangeAction {
  const next = validatePilotBilling({ signupCountry: newCountry, billingCountry: newCountry, billingRegion: newRegion });
  if (next.ok && (newCountry ?? "").toUpperCase() === signupCountry.toUpperCase()) return "keep";
  if (next.ok) return "owner-review";
  if (next.reason === "quebec-excluded" || next.reason === "billing-country-not-in-pilot" || next.reason === "market-not-in-pilot") {
    return "stop-at-period-end";
  }
  return "owner-review";
}
