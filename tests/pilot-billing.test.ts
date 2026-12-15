import { describe, expect, it } from "vitest";
import { billingChangePolicy, billingFromCheckoutSession, isQuebec, validatePilotBilling } from "../src/lib/pilot/billing";

describe("pilot billing: CA and US match, Quebec is excluded", () => {
  it("accepts a matching US billing case (signup US, billing US, state NY)", () => {
    expect(validatePilotBilling({ signupCountry: "US", billingCountry: "US", billingRegion: "NY" })).toEqual({ ok: true, market: "US" });
  });
  it("accepts a matching CA case outside Quebec (Ontario)", () => {
    expect(validatePilotBilling({ signupCountry: "CA", billingCountry: "CA", billingRegion: "ON" })).toEqual({ ok: true, market: "CA" });
  });
  it("refuses a mismatch: signup US, billing CA", () => {
    expect(validatePilotBilling({ signupCountry: "US", billingCountry: "CA", billingRegion: "BC" })).toEqual({ ok: false, reason: "billing-country-mismatch" });
  });
  it("refuses Quebec in every spelling, and Quebec is checked first", () => {
    for (const region of ["QC", "qc", "PQ", "Quebec", "Québec"]) {
      expect(isQuebec(region)).toBe(true);
      expect(validatePilotBilling({ signupCountry: "CA", billingCountry: "CA", billingRegion: region })).toEqual({ ok: false, reason: "quebec-excluded" });
    }
  });
  it("refuses a country outside the pilot, even if the signup country matches it", () => {
    expect(validatePilotBilling({ signupCountry: "GB", billingCountry: "GB", billingRegion: "ENG" })).toEqual({ ok: false, reason: "market-not-in-pilot" });
  });
  it("refuses a missing or unrecognised region", () => {
    expect(validatePilotBilling({ signupCountry: "CA", billingCountry: "CA", billingRegion: "" })).toEqual({ ok: false, reason: "region-missing" });
    expect(validatePilotBilling({ signupCountry: "US", billingCountry: "US", billingRegion: "ZZ" })).toEqual({ ok: false, reason: "region-not-recognised" });
  });
  it("fails closed when the signup country is missing", () => {
    expect(validatePilotBilling({ signupCountry: null, billingCountry: "CA", billingRegion: "ON" }).ok).toBe(false);
  });
});

describe("billing location from Stripe's Checkout Session", () => {
  it("reads country and state from customer_details, and tolerates missing fields", () => {
    expect(billingFromCheckoutSession({ customer_details: { address: { country: "US", state: "NY" } } })).toEqual({ billingCountry: "US", billingRegion: "NY" });
    expect(billingFromCheckoutSession({})).toEqual({ billingCountry: null, billingRegion: null });
  });
});

describe("billing change policy after signup", () => {
  it("keeps the subscription when nothing relevant changed", () => {
    expect(billingChangePolicy("US", "US", "NY")).toBe("keep");
  });
  it("stops at the period end for a move to Quebec or outside the pilot", () => {
    expect(billingChangePolicy("CA", "CA", "QC")).toBe("stop-at-period-end");
    expect(billingChangePolicy("US", "GB", null)).toBe("stop-at-period-end");
  });
  it("sends a CA to US move to owner review, because the market changed", () => {
    expect(billingChangePolicy("CA", "US", "WA")).toBe("owner-review");
  });
});
