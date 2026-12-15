/**
 * Pilot preflight for a signup that would start a Managed Checkout. Pure. Runs before any
 * database write, so a refused signup leaves no parent or child behind. Fails closed.
 */
import { validatePilotBilling, type BillingRefusal } from "./billing";
import { authorisedCurrencies, planFor, priceIdFor, type Currency, type Plan } from "./plans";

export type GateRefusal =
  | BillingRefusal
  | "managed-not-approved"
  | "stripe-not-configured"
  | "children-before-checkout"
  | "plan-required"
  | "plan-not-offered"
  | "currency-not-authorised"
  | "price-not-configured"
  | "product-not-configured";

export type GateResult =
  | { ok: true; plan: Plan; priceId: string; productId: string }
  | { ok: false; status: 400 | 403; reason: GateRefusal };

/** Billing country to the one currency it may pay in. Anything else has no currency. */
export const CURRENCY_FOR_COUNTRY: Record<string, Currency | undefined> = { CA: "CAD", US: "USD" };

export type PreflightInput = {
  country: string;
  plan: string | undefined;
  billingCountry: string | undefined;
  billingRegion: string | undefined;
  childCount: number;
  hasStripeKey: boolean;
};

export function pilotPreflight(input: PreflightInput, env: Record<string, string | undefined>): GateResult {
  if (env.PILOT_MANAGED_SANDBOX_APPROVED !== "1") return { ok: false, status: 403, reason: "managed-not-approved" };
  if (!input.hasStripeKey) return { ok: false, status: 403, reason: "stripe-not-configured" };
  // Before checkout the pilot takes no child details or answers at all. Children come after entitlement.
  if (input.childCount !== 0) return { ok: false, status: 400, reason: "children-before-checkout" };

  const billing = validatePilotBilling({ signupCountry: input.country, billingCountry: input.billingCountry, billingRegion: input.billingRegion });
  if (!billing.ok) return { ok: false, status: 403, reason: billing.reason };

  const currency = CURRENCY_FOR_COUNTRY[billing.market];
  if (!currency || !authorisedCurrencies(env).includes(currency)) return { ok: false, status: 403, reason: "currency-not-authorised" };

  if (!input.plan) return { ok: false, status: 400, reason: "plan-required" };
  const plan = planFor(input.plan, currency);
  if (!plan) return { ok: false, status: 400, reason: "plan-not-offered" };

  const priceId = priceIdFor(plan, env);
  if (!priceId) return { ok: false, status: 403, reason: "price-not-configured" };
  const productId = env.STRIPE_PRODUCT_ID?.trim();
  if (!productId) return { ok: false, status: 403, reason: "product-not-configured" };

  return { ok: true, plan, priceId, productId };
}
