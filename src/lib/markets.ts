/**
 * Markets for the site, and which ones may take paid signups. The site is
 * English-language and open to read everywhere. Paid signup is fail-closed:
 * a country must be in the PAID_SIGNUP_COUNTRIES env list AND be marked
 * "pilot" or "cleared" here. Anything else is refused on the server.
 */
export type MarketStatus = "pilot" | "cleared" | "review" | "not-yet";

export const MARKETS: { code: string; name: string; currency: string; status: MarketStatus }[] = [
  { code: "CA", name: "Canada", currency: "CAD", status: "pilot" },
  { code: "US", name: "United States", currency: "USD", status: "review" },
  { code: "GB", name: "United Kingdom", currency: "GBP", status: "review" },
  { code: "IE", name: "Ireland", currency: "EUR", status: "review" },
  { code: "AU", name: "Australia", currency: "AUD", status: "review" },
  { code: "NZ", name: "New Zealand", currency: "NZD", status: "review" },
];

export function marketFor(code: string | null | undefined) {
  return MARKETS.find((m) => m.code === code) ?? null;
}

/** Fail closed: unknown, missing, not-listed or not-yet-cleared countries are refused. */
export function paidSignupAllowed(code: string | null | undefined, allowlist: string): boolean {
  const m = marketFor(code);
  if (!m || (m.status !== "pilot" && m.status !== "cleared")) return false;
  const listed = allowlist.split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
  return listed.includes(m.code);
}

/** The price line is shown only for cleared markets, in that market's currency. */
export function priceLineFor(code: string | null | undefined, priceByCode: Record<string, string>): string | null {
  const m = marketFor(code);
  if (!m || !paidSignupAllowed(code, "CA,US,GB,IE,AU,NZ")) return null;
  return priceByCode[m.code] ?? null;
}
