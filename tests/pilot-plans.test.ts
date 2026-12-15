import { describe, expect, it } from "vitest";
import { PLANS, TRIAL_DAYS, authorisedCurrencies, planFor, planTerms, priceEnvName, priceIdFor, verifyPrice, type PriceFacts } from "../src/lib/pilot/plans";

const PRODUCT = "prod_pilot_fixture";
const good = (over: Partial<PriceFacts> = {}): PriceFacts => ({
  id: "price_pilot_fixture_monthly_cad",
  active: true,
  currency: "cad",
  unit_amount: 1000,
  type: "recurring",
  recurring: { interval: "month", interval_count: 1 },
  product: PRODUCT,
  ...over,
});

describe("plans: fixed sticker prices per currency, no conversion", () => {
  it("has 10 monthly and 100 annual in CAD, USD, GBP and EUR", () => {
    for (const cur of ["CAD", "USD", "GBP", "EUR"] as const) {
      expect(PLANS[`monthly:${cur}`]).toMatchObject({ amountMajor: 10, amountCents: 1000, interval: "month", currency: cur });
      expect(PLANS[`annual:${cur}`]).toMatchObject({ amountMajor: 100, amountCents: 10000, interval: "year", currency: cur });
    }
  });
  it("annual is 20 less than twelve monthly payments, in the same currency", () => {
    for (const cur of ["CAD", "USD", "GBP", "EUR"] as const) expect(PLANS[`monthly:${cur}`].amountMajor * 12 - PLANS[`annual:${cur}`].amountMajor).toBe(20);
  });
  it("uses a 14-day free trial", () => {
    expect(TRIAL_DAYS).toBe(14);
  });
  it("authorises only CAD unless the owner config lists more", () => {
    expect(authorisedCurrencies({})).toEqual(["CAD"]);
    expect(authorisedCurrencies({ PILOT_CHECKOUT_CURRENCIES: "CAD,USD" })).toEqual(["CAD", "USD"]);
    expect(authorisedCurrencies({ PILOT_CHECKOUT_CURRENCIES: "AUD,NZD" })).toEqual([]);
  });
  it("finds the plan for a currency, and nothing for a currency without a price", () => {
    expect(planFor("annual", "cad")?.amountMajor).toBe(100);
    expect(planFor("monthly", "AUD")).toBeNull();
    expect(planFor("lifetime", "CAD")).toBeNull();
  });
});

describe("verifyPrice refuses any drift before checkout", () => {
  it("accepts the exact approved CAD price", () => {
    expect(verifyPrice(good(), PLANS["monthly:CAD"], PRODUCT)).toEqual({ ok: true });
  });
  it("refuses a CAD plan checked against a USD price, even at the same amount", () => {
    expect(verifyPrice(good({ currency: "usd" }), PLANS["monthly:CAD"], PRODUCT).ok).toBe(false);
  });
  it("refuses a different amount, interval, product, inactive or non-recurring price", () => {
    expect(verifyPrice(good({ unit_amount: 1100 }), PLANS["monthly:CAD"], PRODUCT).ok).toBe(false);
    expect(verifyPrice(good({ recurring: { interval: "year", interval_count: 1 } }), PLANS["monthly:CAD"], PRODUCT).ok).toBe(false);
    expect(verifyPrice(good({ product: "prod_other" }), PLANS["monthly:CAD"], PRODUCT).ok).toBe(false);
    expect(verifyPrice(good({ active: false }), PLANS["monthly:CAD"], PRODUCT).ok).toBe(false);
    expect(verifyPrice(good({ type: "one_time", recurring: null }), PLANS["monthly:CAD"], PRODUCT).ok).toBe(false);
  });
  it("refuses when the product ID is not configured", () => {
    expect(verifyPrice(good(), PLANS["monthly:CAD"], null).ok).toBe(false);
  });
  it("accepts an expanded product object with the same ID", () => {
    expect(verifyPrice(good({ product: { id: PRODUCT } }), PLANS["monthly:CAD"], PRODUCT)).toEqual({ ok: true });
  });
});

describe("price IDs are selected on the server, one per plan and currency", () => {
  it("names the env var by plan and currency, and rejects an empty value", () => {
    expect(priceEnvName(PLANS["annual:CAD"])).toBe("STRIPE_PRICE_ANNUAL_CAD");
    expect(priceIdFor(PLANS["annual:CAD"], { STRIPE_PRICE_ANNUAL_CAD: " price_fixture_annual_cad " })).toBe("price_fixture_annual_cad");
    expect(priceIdFor(PLANS["annual:CAD"], { STRIPE_PRICE_ANNUAL_CAD: "  " })).toBeNull();
    expect(priceIdFor(PLANS["monthly:USD"], { STRIPE_PRICE_ANNUAL_CAD: "price_x" })).toBeNull();
  });
});

describe("plan terms: first charge and cancel-before date", () => {
  const start = new Date("2026-12-01T12:00:00Z");
  it("first billing is exactly 14 days after the trial starts, and cancel-before is that instant", () => {
    const t = planTerms(PLANS["monthly:CAD"], start);
    expect(t.firstBillingAt.toISOString()).toBe("2026-12-15T12:00:00.000Z");
    expect(t.cancelBefore.getTime()).toBe(t.firstBillingAt.getTime());
  });
  it("states the renewal fee and interval in the local currency, with no conversion", () => {
    expect(planTerms(PLANS["monthly:CAD"], start).renewalFeeLabel).toBe("CAD 10.00 per month");
    expect(planTerms(PLANS["annual:GBP"], start).renewalFeeLabel).toBe("GBP 100.00 per year");
  });
});
