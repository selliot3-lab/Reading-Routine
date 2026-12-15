/**
 * Route-level pilot test: the real signup route, against a disposable local Postgres, with
 * Stripe replaced by a stub at the getStripe seam. No network call.
 * Runs only when PILOT_DATABASE_URL points at localhost and a database named reading_pilot*.
 *
 * Owner pilot order: before checkout the server stores only the adult's pending row. Any child
 * data in the signup body is refused, and no child row is written.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const stub = vi.hoisted(() => ({
  customers: [] as Record<string, unknown>[],
  sessions: [] as Record<string, unknown>[],
  priceOverride: null as null | Record<string, unknown>,
  sessionOverride: null as null | Record<string, unknown>,
  seq: 0,
}));

vi.mock("@/lib/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/stripe")>();
  const fake = {
    prices: {
      retrieve: async (id: string) => {
        if (stub.priceOverride) return stub.priceOverride;
        const annual = id.includes("annual");
        return {
          id,
          active: true,
          currency: "cad",
          unit_amount: annual ? 10000 : 1000,
          type: "recurring",
          recurring: { interval: annual ? "year" : "month", interval_count: 1 },
          product: "prod_fixture",
        };
      },
    },
    customers: {
      create: async (params: Record<string, unknown>) => {
        stub.customers.push(params);
        return { id: `cus_fixture_${++stub.seq}` };
      },
    },
    checkout: {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          stub.sessions.push(params);
          return (
            stub.sessionOverride ?? {
              id: `cs_fixture_${++stub.seq}`,
              object: "checkout.session",
              mode: params.mode,
              url: "https://checkout.stripe.test/c/fixture",
              currency: "cad",
              managed_payments: { enabled: true },
            }
          );
        },
      },
    },
  };
  return { ...actual, getStripe: () => fake as unknown as ReturnType<typeof actual.getStripe> };
});

const DB_URL = process.env.PILOT_DATABASE_URL ?? "";
const dbOk = /^postgres(ql)?:\/\/[^@]*@(localhost|127\.0\.0\.1):\d+\/reading_pilot/.test(DB_URL);

let POST: (req: Request) => Promise<Response>;
let dbModule: typeof import("../src/lib/db");
let schemaModule: typeof import("../src/lib/db/schema");
let drizzleEq: typeof import("drizzle-orm").eq;

beforeAll(async () => {
  if (!dbOk) return;
  process.env.DATABASE_URL = DB_URL;
  process.env.SITE_STAGING = "0";
  process.env.PILOT_MODE = "1";
  process.env.SESSION_SECRET = "pilot-route-session-secret-not-real-0123456789";
  process.env.PAID_SIGNUP_COUNTRIES = "CA";
  process.env.PILOT_MANAGED_SANDBOX_APPROVED = "1";
  process.env.STRIPE_SECRET_KEY = "sk_test_pilot_fixture_not_real";
  process.env.STRIPE_PRODUCT_ID = "prod_fixture";
  process.env.STRIPE_PRICE_MONTHLY_CAD = "price_fixture_monthly_cad";
  process.env.STRIPE_PRICE_ANNUAL_CAD = "price_fixture_annual_cad";
  process.env.APP_URL = "http://localhost:3000";
  delete process.env.PILOT_CHECKOUT_CURRENCIES;
  ({ POST } = await import("../src/app/api/signup/route"));
  dbModule = await import("../src/lib/db");
  schemaModule = await import("../src/lib/db/schema");
  ({ eq: drizzleEq } = await import("drizzle-orm"));
});

const post = (fn: (r: Request) => Promise<Response>, body: unknown) =>
  fn(new Request("http://test/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

/** Before checkout the body carries only the adult's contact, plan and billing. No child. */
function signup(opts: { email: string; plan?: string; billing?: { country: string; region: string }; country?: string; children?: unknown[] }) {
  return {
    email: opts.email,
    firstName: "Pat",
    deliveryTime: "19:30",
    timezone: "America/Vancouver",
    consent: true,
    country: opts.country ?? "CA",
    plan: opts.plan,
    billing: opts.billing ?? { country: "CA", region: "ON" },
    ...(opts.children ? { children: opts.children } : {}),
  };
}

const childDraft = { firstName: "Sam (fixture)", age: 6, pronouns: "they", interests: [], favouriteThings: null, specialPeople: [], pets: [], placementToken: "" };

const uniqueEmail = (tag: string) => `pilot-${tag}-${Math.random().toString(36).slice(2, 10)}@example.invalid`;

describe.skipIf(!dbOk)("pilot signup through the real route, Managed Checkout, disposable Postgres", () => {
  beforeEach(() => {
    stub.customers.length = 0;
    stub.sessions.length = 0;
    stub.priceOverride = null;
    stub.sessionOverride = null;
  });

  const parentRow = async (email: string) =>
    dbModule.db.query.parents.findFirst({ where: drizzleEq(schemaModule.parents.email, email) });

  for (const plan of ["monthly", "annual"] as const) {
    it(`CA$${plan === "monthly" ? 10 : 100} ${plan}: sends one Managed subscription, 14 days free, and stores only the pending adult row`, async () => {
      const email = uniqueEmail(`ca-${plan}`);
      const res = await post(POST, signup({ email, plan }));
      expect(res.status).toBe(200);
      expect((await res.json()).redirect).toBe("https://checkout.stripe.test/c/fixture");

      expect(stub.sessions).toHaveLength(1);
      const p = stub.sessions[0];
      expect(p.mode).toBe("subscription");
      expect(p.managed_payments).toEqual({ enabled: true });
      expect((p.subscription_data as { trial_period_days: number }).trial_period_days).toBe(14);
      expect(p.line_items).toEqual([{ price: `price_fixture_${plan}_cad`, quantity: 1 }]);
      for (const forbidden of ["automatic_tax", "adaptive_pricing", "currency", "payment_method_types"]) expect(p).not.toHaveProperty(forbidden);
      expect(p.billing_address_collection).toBe("required");

      // Stripe only hears the parent's email and our parent ID.
      expect(stub.customers[0]).toMatchObject({ email });

      const row = await parentRow(email);
      expect(row).toMatchObject({ country: "CA", subscriptionStatus: "none", stripeCustomerId: expect.stringMatching(/^cus_/) });
      // Before checkout there is no child at all: the child profile comes after a verified trial.
      const kids = await dbModule.db.query.children.findMany({ where: drizzleEq(schemaModule.children.parentId, row!.id) });
      expect(kids).toHaveLength(0);
    });
  }

  it("refuses Quebec before any write", async () => {
    const email = uniqueEmail("qc");
    const res = await post(POST, signup({ email, plan: "monthly", billing: { country: "CA", region: "QC" } }));
    expect(res.status).toBe(403);
    expect((await res.json()).reason).toBe("quebec-excluded");
    expect(await parentRow(email)).toBeUndefined();
    expect(stub.sessions).toHaveLength(0);
  });

  it("refuses a US signup in pilot: USD is not authorised, so no USD checkout, no write", async () => {
    const email = uniqueEmail("us");
    const res = await post(POST, signup({ email, plan: "monthly", country: "US", billing: { country: "US", region: "NY" } }));
    expect(res.status).toBe(403);
    expect((await res.json()).reason).toBe("currency-not-authorised");
    expect(await parentRow(email)).toBeUndefined();
  });

  it("refuses a billing country that does not match the signup country", async () => {
    const email = uniqueEmail("mismatch");
    const res = await post(POST, signup({ email, plan: "annual", billing: { country: "US", region: "WA" } }));
    expect((await res.json()).reason).toBe("billing-country-mismatch");
    expect(await parentRow(email)).toBeUndefined();
  });

  it("refuses a signup with no plan, and a plan that is not offered", async () => {
    const e1 = uniqueEmail("noplan");
    expect((await post(POST, signup({ email: e1 }))).status).toBe(400);
    const e2 = uniqueEmail("lifetime");
    expect((await post(POST, signup({ email: e2, plan: "lifetime" }))).status).toBe(400);
    expect(await parentRow(e1)).toBeUndefined();
    expect(await parentRow(e2)).toBeUndefined();
  });

  it("refuses price drift on Stripe before any write", async () => {
    stub.priceOverride = { id: "price_fixture_monthly_cad", active: true, currency: "cad", unit_amount: 1100, type: "recurring", recurring: { interval: "month", interval_count: 1 }, product: "prod_fixture" };
    const email = uniqueEmail("drift");
    const res = await post(POST, signup({ email, plan: "monthly" }));
    expect((await res.json()).reason).toBe("price-drift");
    expect(res.status).toBe(403);
    expect(await parentRow(email)).toBeUndefined();
    expect(stub.sessions).toHaveLength(0);
  });

  it("a non-Managed session is refused: no URL is returned, and the parent is not entitled", async () => {
    stub.sessionOverride = { id: "cs_fixture_standard", mode: "subscription", url: "https://checkout.stripe.test/c/standard", currency: "cad", managed_payments: { enabled: false } };
    const email = uniqueEmail("standard");
    const res = await post(POST, signup({ email, plan: "monthly" }));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.reason).toBe("response-managed-not-enabled");
    expect(body.redirect).toBeUndefined();
    expect(body.url).toBeUndefined();
    const row = await parentRow(email);
    expect(row?.subscriptionStatus).toBe("none");
  });

  it("a session with automatic tax or adaptive pricing is refused", async () => {
    stub.sessionOverride = { id: "cs_fixture_tax", mode: "subscription", url: "https://checkout.stripe.test/c/tax", currency: "cad", managed_payments: { enabled: true }, automatic_tax: { enabled: true } };
    const res = await post(POST, signup({ email: uniqueEmail("tax"), plan: "monthly" }));
    expect((await res.json()).reason).toBe("response-automatic-tax-conflict");
  });

  it("refuses any child in the signup body before checkout: no parent, no child, no Stripe call", async () => {
    const email = uniqueEmail("kids");
    const res = await post(POST, signup({ email, plan: "monthly", children: [childDraft] }));
    expect(res.status).toBe(400);
    expect((await res.json()).reason).toBe("children-before-checkout");
    expect(await parentRow(email)).toBeUndefined();
    expect(stub.customers).toHaveLength(0);
    expect(stub.sessions).toHaveLength(0);
  });

  it("cancel and retry: a second attempt without a child reuses the Stripe customer and writes no child", async () => {
    const email = uniqueEmail("retry");
    expect((await post(POST, signup({ email, plan: "monthly" }))).status).toBe(200);
    expect((await post(POST, signup({ email, plan: "annual" }))).status).toBe(200);
    expect(stub.customers).toHaveLength(1);
    expect(stub.sessions).toHaveLength(2);
    const row = await parentRow(email);
    const kids = await dbModule.db.query.children.findMany({ where: drizzleEq(schemaModule.children.parentId, row!.id) });
    expect(kids).toHaveLength(0);
    expect(row?.subscriptionStatus).toBe("none");
  });
});
