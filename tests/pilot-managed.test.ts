import { describe, expect, it } from "vitest";
import { PLANS } from "../src/lib/pilot/plans";
import { assertManagedSession, assertOutgoingParams, buildManagedCheckoutParams, ManagedRefusal } from "../src/lib/pilot/managedCheckout";
import { pilotPreflight, type PreflightInput } from "../src/lib/pilot/signupGate";

const env = {
  PILOT_MANAGED_SANDBOX_APPROVED: "1",
  STRIPE_PRODUCT_ID: "prod_fixture",
  STRIPE_PRICE_MONTHLY_CAD: "price_fixture_monthly_cad",
  STRIPE_PRICE_ANNUAL_CAD: "price_fixture_annual_cad",
  STRIPE_PRICE_MONTHLY_USD: "price_fixture_monthly_usd",
  PILOT_CHECKOUT_CURRENCIES: "CAD",
};
const ca: PreflightInput = { country: "CA", plan: "monthly", billingCountry: "CA", billingRegion: "ON", childCount: 0, hasStripeKey: true };

const params = (plan: "monthly" | "annual" = "monthly") =>
  buildManagedCheckoutParams({ plan: PLANS[`${plan}:CAD`], priceId: `price_fixture_${plan}_cad`, customerId: "cus_fixture", parentId: "parent-1", appUrl: "http://localhost:3000/" });

describe("managed request: the pinned contract", () => {
  it("builds a Managed subscription with 14 days free and no conflicting flags, for CA$10 and CA$100", () => {
    for (const plan of ["monthly", "annual"] as const) {
      const p = params(plan);
      expect(p.mode).toBe("subscription");
      expect(p.managed_payments).toEqual({ enabled: true });
      expect(p.subscription_data.trial_period_days).toBe(14);
      expect(p.line_items).toEqual([{ price: `price_fixture_${plan}_cad`, quantity: 1 }]);
      expect(p.billing_address_collection).toBe("required");
      expect(p).not.toHaveProperty("automatic_tax");
      expect(p).not.toHaveProperty("adaptive_pricing");
      expect(p).not.toHaveProperty("currency");
      expect(() => assertOutgoingParams(p as unknown as Record<string, unknown>, PLANS[`${plan}:CAD`])).not.toThrow();
    }
  });
  it("trims the trailing slash from the app URL, and carries only the parent ID as metadata", () => {
    expect(params().success_url).toBe("http://localhost:3000/welcome?session_id={CHECKOUT_SESSION_ID}");
    expect(params().metadata).toEqual({ parentId: "parent-1" });
  });
  it("refuses malformed Stripe IDs before building anything", () => {
    expect(() => buildManagedCheckoutParams({ plan: PLANS["monthly:CAD"], priceId: "pr_bad", customerId: "cus_x", parentId: "p", appUrl: "http://x" })).toThrow(ManagedRefusal);
  });
  it("refuses our own params if automatic_tax, adaptive_pricing, currency or a wrong trial slip in", () => {
    const base = params() as unknown as Record<string, unknown>;
    for (const extra of [{ automatic_tax: { enabled: true } }, { adaptive_pricing: { enabled: true } }, { currency: "usd" }]) {
      expect(() => assertOutgoingParams({ ...base, ...extra }, PLANS["monthly:CAD"])).toThrow(ManagedRefusal);
    }
    expect(() => assertOutgoingParams({ ...base, managed_payments: { enabled: false } }, PLANS["monthly:CAD"])).toThrow(/managed-flag-missing/);
    expect(() => assertOutgoingParams({ ...base, subscription_data: { trial_period_days: 7 } }, PLANS["monthly:CAD"])).toThrow(/trial-days-wrong/);
    expect(() => assertOutgoingParams({ ...base, mode: "payment" }, PLANS["monthly:CAD"])).toThrow(/wrong-mode/);
  });
});

describe("managed response: fail closed", () => {
  const good = { mode: "subscription", url: "https://checkout.stripe.test/c/fixture", currency: "cad", managed_payments: { enabled: true } };
  it("accepts a Managed subscription session in CAD and returns its URL", () => {
    expect(assertManagedSession(good, PLANS["monthly:CAD"])).toEqual({ url: good.url });
  });
  it("refuses a standard (non-Managed) session, wrong mode, currency drift, conflicts and a missing URL", () => {
    expect(() => assertManagedSession({ ...good, managed_payments: { enabled: false } }, PLANS["monthly:CAD"])).toThrow(/managed-not-enabled/);
    expect(() => assertManagedSession({ ...good, managed_payments: null }, PLANS["monthly:CAD"])).toThrow(/managed-not-enabled/);
    expect(() => assertManagedSession({ ...good, mode: "payment" }, PLANS["monthly:CAD"])).toThrow(/wrong-mode/);
    expect(() => assertManagedSession({ ...good, currency: "usd" }, PLANS["monthly:CAD"])).toThrow(/currency-drift/);
    expect(() => assertManagedSession({ ...good, automatic_tax: { enabled: true } }, PLANS["monthly:CAD"])).toThrow(/automatic-tax/);
    expect(() => assertManagedSession({ ...good, adaptive_pricing: { enabled: true } }, PLANS["monthly:CAD"])).toThrow(/adaptive-pricing/);
    expect(() => assertManagedSession({ ...good, url: null }, PLANS["monthly:CAD"])).toThrow(/no-url/);
  });
});

describe("pilot preflight: refuses before any write", () => {
  it("passes a CA monthly and a CA annual signup with an authorised CAD price", () => {
    const m = pilotPreflight({ ...ca, plan: "monthly" }, env);
    expect(m).toMatchObject({ ok: true, priceId: "price_fixture_monthly_cad", productId: "prod_fixture" });
    expect(pilotPreflight({ ...ca, plan: "annual" }, { ...env, STRIPE_PRICE_ANNUAL_CAD: "price_fixture_annual_cad" })).toMatchObject({ ok: true, priceId: "price_fixture_annual_cad" });
  });
  it("refuses unless the sandbox approval is set to exactly 1", () => {
    expect(pilotPreflight(ca, { ...env, PILOT_MANAGED_SANDBOX_APPROVED: "" })).toMatchObject({ ok: false, reason: "managed-not-approved" });
    expect(pilotPreflight(ca, { ...env, PILOT_MANAGED_SANDBOX_APPROVED: "true" })).toMatchObject({ ok: false, reason: "managed-not-approved" });
  });
  it("refuses Quebec, a country mismatch, a missing billing region and a second child", () => {
    expect(pilotPreflight({ ...ca, billingRegion: "QC" }, env)).toMatchObject({ ok: false, reason: "quebec-excluded" });
    expect(pilotPreflight({ ...ca, billingCountry: "US", billingRegion: "NY" }, env)).toMatchObject({ ok: false, reason: "billing-country-mismatch" });
    expect(pilotPreflight({ ...ca, billingRegion: "" }, env)).toMatchObject({ ok: false, reason: "region-missing" });
    expect(pilotPreflight({ ...ca, childCount: 1 }, env)).toMatchObject({ ok: false, status: 400, reason: "children-before-checkout" });
  });
  it("refuses a missing plan, an unknown plan and a missing Stripe key", () => {
    expect(pilotPreflight({ ...ca, plan: undefined }, env)).toMatchObject({ ok: false, status: 400, reason: "plan-required" });
    expect(pilotPreflight({ ...ca, plan: "lifetime" }, env)).toMatchObject({ ok: false, status: 400, reason: "plan-not-offered" });
    expect(pilotPreflight({ ...ca, hasStripeKey: false }, env)).toMatchObject({ ok: false, reason: "stripe-not-configured" });
  });
  it("synthetic USD fixture: refused by default, because only CAD is authorised, and no USD price is approved", () => {
    const us: PreflightInput = { country: "US", plan: "monthly", billingCountry: "US", billingRegion: "NY", childCount: 0, hasStripeKey: true };
    expect(pilotPreflight(us, env)).toMatchObject({ ok: false, reason: "currency-not-authorised" });
  });
  it("synthetic USD fixture: a test-only currency list is the only way to pass the gate, and the USD price must still be configured", () => {
    const us: PreflightInput = { country: "US", plan: "monthly", billingCountry: "US", billingRegion: "NY", childCount: 0, hasStripeKey: true };
    const testOnly = { ...env, PILOT_CHECKOUT_CURRENCIES: "CAD,USD" };
    expect(pilotPreflight(us, testOnly)).toMatchObject({ ok: true, priceId: "price_fixture_monthly_usd" });
    expect(pilotPreflight({ ...us, plan: "annual" }, testOnly)).toMatchObject({ ok: false, reason: "price-not-configured" });
  });
  it("refuses when the product ID is not configured", () => {
    expect(pilotPreflight(ca, { ...env, STRIPE_PRODUCT_ID: "" })).toMatchObject({ ok: false, reason: "product-not-configured" });
  });
});
