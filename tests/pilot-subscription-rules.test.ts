import { describe, expect, it } from "vitest";
import { PILOT_ENTITLED_STATUSES, ENTITLED_STATUSES, pilotEntitledStatuses } from "../src/lib/entitlement";
import { isStale, verifyForEntitlement, type CheckFacts, type SubscriptionFacts } from "../src/lib/pilot/subscriptionRules";
import type { PriceFacts } from "../src/lib/pilot/plans";

const PRODUCT = "prod_fixture";
const price = (over: Partial<PriceFacts> = {}): PriceFacts => ({
  id: "price_fixture_monthly_cad",
  active: true,
  currency: "cad",
  unit_amount: 1000,
  type: "recurring",
  recurring: { interval: "month", interval_count: 1 },
  product: PRODUCT,
  ...over,
});
const sub = (over: Partial<SubscriptionFacts> = {}, p: Partial<PriceFacts> = {}): SubscriptionFacts => ({
  id: "sub_fixture",
  livemode: false,
  status: "trialing",
  customer: "cus_fixture",
  metadata: { parentId: "11111111-1111-4111-8111-111111111111" },
  items: { data: [{ price: price(p) }] },
  ...over,
});
const parent = { id: "11111111-1111-4111-8111-111111111111", stripeCustomerId: "cus_fixture", country: "CA" };
const check = (over: Partial<CheckFacts> = {}): CheckFacts => ({
  subscriptionId: "sub_fixture",
  parentId: parent.id,
  priceId: "price_fixture_monthly_cad",
  currency: "CAD",
  billingCountry: "CA",
  billingRegion: "ON",
  ...over,
});
const verify = (opts: { sub?: SubscriptionFacts; check?: CheckFacts | null; parent?: typeof parent; authorised?: ("CAD" | "USD")[] } = {}) =>
  verifyForEntitlement({
    sub: opts.sub ?? sub(),
    parent: opts.parent ?? parent,
    check: opts.check === undefined ? check() : opts.check,
    productId: PRODUCT,
    authorised: opts.authorised ?? ["CAD"],
  });

describe("entitlement needs a verified checkout and an authoritative subscription", () => {
  it("entitles a verified CA monthly trial", () => {
    expect(verify()).toEqual({ ok: true, plan: expect.objectContaining({ id: "monthly", currency: "CAD" }) });
  });
  it("refuses an unconfirmed subscription (out-of-order event before checkout)", () => {
    expect(verify({ check: null })).toEqual({ ok: false, reason: "not-confirmed" });
  });
  it("refuses live mode, customer mismatch and parent mismatch", () => {
    expect(verify({ sub: sub({ livemode: true }) })).toEqual({ ok: false, reason: "live-mode" });
    expect(verify({ sub: sub({ customer: "cus_other" }) })).toEqual({ ok: false, reason: "customer-mismatch" });
    expect(verify({ sub: sub({ metadata: { parentId: "22222222-2222-4222-8222-222222222222" } }) })).toEqual({ ok: false, reason: "parent-mismatch" });
  });
  it("refuses a price that changed after confirmation, and a price that drifted from the approved amount", () => {
    expect(verify({ check: check({ priceId: "price_fixture_old" }) })).toEqual({ ok: false, reason: "price-changed" });
    expect(verify({ sub: sub({}, { unit_amount: 1100 }) }).ok).toBe(false);
  });
  it("refuses a currency that is not authorised, even with a matching price", () => {
    expect(verify({ check: check({ currency: "USD" }), authorised: ["CAD"] })).toEqual({ ok: false, reason: "currency-not-authorised" });
  });
  it("refuses billing that does not match the signup country, and Quebec", () => {
    expect(verify({ check: check({ billingCountry: "US", billingRegion: "NY" }) }).ok).toBe(false);
    expect(verify({ check: check({ billingRegion: "QC" }) })).toEqual({ ok: false, reason: "billing: quebec-excluded" });
  });
  it("refuses more than one subscription item", () => {
    const two = sub();
    two.items.data.push({ price: price() });
    expect(verify({ sub: two })).toEqual({ ok: false, reason: "item-count" });
  });
});

describe("statuses that entitle: production versus pilot", () => {
  it("production never entitles past_due; the pilot keeps it during Stripe's retry window only", () => {
    expect(ENTITLED_STATUSES).not.toContain("past_due");
    expect(PILOT_ENTITLED_STATUSES).toContain("past_due");
    expect(pilotEntitledStatuses(true)).toEqual(PILOT_ENTITLED_STATUSES);
    expect(pilotEntitledStatuses(false)).toEqual(ENTITLED_STATUSES);
    for (const s of ["canceled", "unpaid", "incomplete", "paused", "none"]) expect(pilotEntitledStatuses(true)).not.toContain(s);
  });
});

describe("stale events are skipped", () => {
  it("skips an event older than one already applied for the same subscription", () => {
    expect(isStale(100, 200)).toBe(true);
    expect(isStale(200, 200)).toBe(false);
    expect(isStale(300, null)).toBe(false);
  });
});
