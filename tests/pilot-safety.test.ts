import { beforeAll, describe, expect, it } from "vitest";
import { assertPilotStripeKey, isLiveStripeKey, ownerAllowed, pilotRefusesEvent } from "../src/lib/pilot";

// All key-shaped strings below are obvious fixtures. None is a real credential.
describe("pilot: Stripe key rules", () => {
  it("recognises live keys of every kind", () => {
    expect(isLiveStripeKey("sk_live_fixture")).toBe(true);
    expect(isLiveStripeKey("rk_live_fixture")).toBe(true);
    expect(isLiveStripeKey("pk_live_fixture")).toBe(true);
    expect(isLiveStripeKey("sk_test_fixture")).toBe(false);
  });

  it("refuses a live key in pilot mode", () => {
    expect(() => assertPilotStripeKey("sk_live_fixture", true)).toThrow(/refuses live Stripe keys/);
    expect(() => assertPilotStripeKey("rk_live_fixture", true)).toThrow(/refuses live Stripe keys/);
  });

  it("refuses an empty or non-test key in pilot mode, and never echoes the key", () => {
    expect(() => assertPilotStripeKey("", true)).toThrow(/None is set/);
    let message = "";
    try {
      assertPilotStripeKey("some_other_fixture", true);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/sk_test_/);
    expect(message).not.toContain("some_other_fixture");
  });

  it("accepts a test key in pilot mode", () => {
    expect(() => assertPilotStripeKey("sk_test_fixture", true)).not.toThrow();
  });

  it("changes nothing when pilot mode is off", () => {
    expect(() => assertPilotStripeKey("sk_live_fixture", false)).not.toThrow();
    expect(() => assertPilotStripeKey("", false)).not.toThrow();
  });
});

describe("pilot: live-mode webhook events", () => {
  it("refuses a live-mode event in pilot mode only", () => {
    expect(pilotRefusesEvent({ livemode: true }, true)).toBe(true);
    expect(pilotRefusesEvent({ livemode: false }, true)).toBe(false);
    expect(pilotRefusesEvent({ livemode: true }, false)).toBe(false);
  });
});

describe("pilot: owner-only access", () => {
  const owners = ["Owner@Example.test", " second@example.test "];

  it("refuses every visitor when pilot mode is off", () => {
    expect(ownerAllowed({ pilotMode: false, signedInEmail: "owner@example.test", ownerEmails: owners })).toBe(false);
  });

  it("refuses an anonymous visitor in pilot mode", () => {
    expect(ownerAllowed({ pilotMode: true, signedInEmail: null, ownerEmails: owners })).toBe(false);
    expect(ownerAllowed({ pilotMode: true, signedInEmail: "   ", ownerEmails: owners })).toBe(false);
  });

  it("refuses a signed-in visitor who is not on the owner list", () => {
    expect(ownerAllowed({ pilotMode: true, signedInEmail: "stranger@example.test", ownerEmails: owners })).toBe(false);
  });

  it("refuses everyone when the owner list is empty", () => {
    expect(ownerAllowed({ pilotMode: true, signedInEmail: "owner@example.test", ownerEmails: [] })).toBe(false);
  });

  it("allows a listed owner, ignoring case and spaces", () => {
    expect(ownerAllowed({ pilotMode: true, signedInEmail: "owner@EXAMPLE.test", ownerEmails: owners })).toBe(true);
    expect(ownerAllowed({ pilotMode: true, signedInEmail: " second@example.test", ownerEmails: owners })).toBe(true);
  });
});

// Simulation: a Stripe-signed live-mode event is posted to the real webhook route.
// Nothing leaves this machine, and no database write happens because the route refuses first.
describe("pilot: webhook route refuses a live-mode event (local simulation)", () => {
  let POST: (req: Request) => Promise<Response>;
  let header = "";
  const payload = JSON.stringify({ id: "evt_fixture", object: "event", type: "customer.subscription.updated", livemode: true, data: { object: {} } });

  beforeAll(async () => {
    process.env.SITE_STAGING = "0";
    process.env.PILOT_MODE = "1";
    process.env.STRIPE_SECRET_KEY = "sk_test_fixture_not_a_key";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture_not_a_secret";
    const Stripe = (await import("stripe")).default;
    header = new Stripe("sk_test_fixture_not_a_key").webhooks.generateTestHeaderString({ payload, secret: "whsec_fixture_not_a_secret" });
    ({ POST } = await import("../src/app/api/stripe/webhook/route"));
  });

  it("returns 400 for a validly signed live-mode event", async () => {
    const res = await POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": header }, body: payload }));
    expect(res.status).toBe(400);
    expect(await res.text()).toMatch(/Live-mode event refused/);
  });
});
