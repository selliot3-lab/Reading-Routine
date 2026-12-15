import { beforeAll, describe, expect, it, vi } from "vitest";

// No browser session exists in these fixture tests, so every pilot route sees a signed-out visitor.
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  currentParentId: async () => null,
}));
import { CA_FAMILY, FIXTURE_STATES, US_FAMILY } from "../src/lib/pilotFixture";
import { ENTITLED_STATUSES, isEntitled } from "../src/lib/entitlement";
import { marketFor, paidSignupAllowed } from "../src/lib/markets";
import { localDate, localMinutes, parseHHMM } from "../src/lib/time";
import type Stripe from "stripe";

// stripe.ts reads env at import, so it is loaded inside beforeAll, after pilot settings are set.
let statusFrom: (sub: Stripe.Subscription) => string;

// Pilot settings for the real routes. Test-mode-shaped values only; no key reaches Stripe.
const SECRET = "pilot-fixture-session-secret-not-real-0123456789";
let signupPost: (req: Request) => Promise<Response>;
let webhookPost: (req: Request) => Promise<Response>;
let verifyPost: (req: Request) => Promise<Response>;

beforeAll(async () => {
  process.env.SITE_STAGING = "0";
  process.env.PILOT_MODE = "1";
  process.env.SESSION_SECRET = SECRET;
  process.env.PAID_SIGNUP_COUNTRIES = "CA,US";
  // Fixture values only. The gate refuses before any Stripe call, so no transport is reached.
  process.env.PILOT_MANAGED_SANDBOX_APPROVED = "1";
  process.env.STRIPE_SECRET_KEY = "sk_test_pilot_fixture_not_real";
  ({ statusFrom } = await import("../src/lib/stripe"));
  ({ POST: signupPost } = await import("../src/app/api/signup/route"));
  ({ POST: webhookPost } = await import("../src/app/api/stripe/webhook/route"));
  ({ POST: verifyPost } = await import("../src/app/api/placement/verify/route"));
});

const all = [true, true, true, true, true];

describe("fixtures are synthetic", () => {
  it("uses reserved .invalid addresses only", () => {
    for (const f of [CA_FAMILY, US_FAMILY]) expect(f.parentEmail.endsWith(".invalid")).toBe(true);
  });

  it("keeps CA and US as separate currencies and billing countries", () => {
    expect(CA_FAMILY.currency).toBe("CAD");
    expect(US_FAMILY.currency).toBe("USD");
    expect(US_FAMILY.billingCountry).not.toBe(US_FAMILY.country);
  });

  it("names the market currency the same way the market table does", () => {
    expect(marketFor("CA")?.currency).toBe(CA_FAMILY.currency);
    expect(marketFor("US")?.currency).toBe(US_FAMILY.currency);
  });
});

describe("entitlement: only trialing or active, and never paused", () => {
  it("entitles trialing and active parents", () => {
    for (const s of ENTITLED_STATUSES) expect(isEntitled(s, false)).toBe(true);
  });

  it("does not entitle any other fixture state", () => {
    for (const s of FIXTURE_STATES) {
      if (s === "trialing" || s === "active") continue;
      expect(isEntitled(s, false)).toBe(false);
    }
  });

  it("does not entitle a paused parent even when trialing or active", () => {
    expect(isEntitled("trialing", true)).toBe(false);
    expect(isEntitled("active", true)).toBe(false);
  });
});

describe("Stripe subscription status maps onto the fixture states", () => {
  const sub = (status: string) => ({ status }) as unknown as Stripe.Subscription;
  it("maps trialing and active through unchanged", () => {
    expect(statusFrom(sub("trialing"))).toBe("trialing");
    expect(statusFrom(sub("active"))).toBe("active");
  });
  it("treats unpaid and expired-incomplete as cancelled, so they are not entitled", () => {
    expect(statusFrom(sub("unpaid"))).toBe("canceled");
    expect(statusFrom(sub("incomplete_expired"))).toBe("canceled");
    expect(isEntitled(statusFrom(sub("unpaid")), false)).toBe(false);
  });
  it("maps paused to paused, which is not entitled", () => {
    expect(statusFrom(sub("paused"))).toBe("paused");
    expect(isEntitled("paused", false)).toBe(false);
  });
});

describe("markets: CA and US differ, and nothing falls back", () => {
  it("allows CA when the pilot list includes it", () => {
    expect(paidSignupAllowed("CA", "CA,US")).toBe(true);
  });
  it("refuses US even when listed, because the market is still under review", () => {
    expect(paidSignupAllowed("US", "CA,US")).toBe(false);
  });
  it("refuses everything when the list is empty (fail closed)", () => {
    expect(paidSignupAllowed("CA", "")).toBe(false);
  });
});

describe("time zones: the same instant is a different local time per family", () => {
  // Offset-independent instants: New York is always three hours behind Vancouver.
  // 2026-12-15 00:30 UTC is 19:30 in New York (Dec 14), and earlier than 19:30 in Vancouver.
  const nyAtSeven = new Date("2026-12-15T00:30:00Z");
  // 2026-12-15 03:30 UTC is past 19:30 in both zones under either offset.
  const both = new Date("2026-12-15T03:30:00Z");
  const due = (tz: string, at: Date) => localMinutes(tz, at) >= parseHHMM("19:30");

  it("delivers to New York before Vancouver", () => {
    expect(localMinutes(US_FAMILY.timezone, nyAtSeven)).toBe(parseHHMM("19:30"));
    expect(due(US_FAMILY.timezone, nyAtSeven)).toBe(true);
    expect(due(CA_FAMILY.timezone, nyAtSeven)).toBe(false);
  });
  it("delivers to both once both are past the chosen time", () => {
    expect(due(CA_FAMILY.timezone, both)).toBe(true);
    expect(due(US_FAMILY.timezone, both)).toBe(true);
  });
  it("gives the same local calendar date at the New York delivery instant for both zones", () => {
    expect(localDate(US_FAMILY.timezone, nyAtSeven)).toBe("2026-12-14");
    expect(localDate(CA_FAMILY.timezone, nyAtSeven)).toBe("2026-12-14");
  });
});

describe("real routes: refusals happen before any database or Stripe call", () => {
  const post = (fn: (r: Request) => Promise<Response>, body: unknown, headers: Record<string, string> = {}) =>
    fn(new Request("http://test/x", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }));

  const child = (extra: Record<string, unknown> = {}) => ({
    firstName: US_FAMILY.child.firstName,
    age: US_FAMILY.child.age,
    pronouns: US_FAMILY.child.pronouns,
    interests: [],
    favouriteThings: null,
    specialPeople: [],
    pets: [],
    ...extra,
  });
  const signupBody = (f: typeof CA_FAMILY | typeof US_FAMILY, country: string, children: unknown[]) => ({
    email: f.parentEmail,
    firstName: f.parentFirstName,
    deliveryTime: f.deliveryTime,
    timezone: f.timezone,
    consent: true,
    country,
    children,
  });

  it("refuses a US signup in pilot with 403: USD is not an authorised checkout currency", async () => {
    const res = await post(signupPost, { ...signupBody(US_FAMILY, "US", []), plan: "monthly", billing: { country: "US", region: "NY" } });
    expect(res.status).toBe(403);
    expect((await res.json()).reason).toBe("currency-not-authorised");
  });

  it("refuses a CA signup with no plan with 400, before any write (the placement requirement is tested in the route suite)", async () => {
    const res = await post(signupPost, { ...signupBody(CA_FAMILY, "CA", []), billing: { country: "CA", region: "ON" } });
    expect(res.status).toBe(400);
    expect((await res.json()).reason).toBe("plan-required");
  });

  it("refuses a webhook event with no Stripe signature, before any database call", async () => {
    const res = await post(webhookPost, { id: "evt_fixture", type: "customer.subscription.updated", livemode: false });
    expect(res.status).toBe(400);
  });

  it("refuses any child in the signup body before checkout, with no write", async () => {
    const res = await post(signupPost, { ...signupBody(CA_FAMILY, "CA", [child()]), plan: "monthly", billing: { country: "CA", region: "ON" } });
    expect(res.status).toBe(400);
    expect((await res.json()).reason).toBe("children-before-checkout");
  });

  it("pilot placement check needs a signed-in, entitled parent and a child draft, so a finished check gives no token here", async () => {
    const res = await post(verifyPost, { marks: { 1: all, 6: [false, false] } });
    expect(res.status).toBe(403);
    expect((await res.json()).token).toBeUndefined();
  });

  it("a blank check gives no token, so no child can be placed without the check", async () => {
    const res = await post(verifyPost, { marks: {} });
    const body = await res.json();
    expect(body.token).toBeUndefined();
  });
});
