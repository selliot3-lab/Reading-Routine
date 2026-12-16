/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Real-route pilot test against a disposable local Postgres: signup, signed Stripe webhooks,
 * and the nightly dispatch with the local outbox. Stripe is stubbed at the getStripe seam;
 * webhook signatures are real (generated with the test secret). Needs PILOT_DATABASE_URL.
 */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

const st = vi.hoisted(() => ({
  // A per-run prefix keeps every Stripe ID unique, so a reused database can never collide.
  run: Math.random().toString(36).slice(2, 8),
  sessions: new Map<string, any>(),
  subs: new Map<string, any>(),
  prices: new Map<string, any>(),
  seq: 0,
  failSubRetrieve: false,
}));

vi.mock("@/lib/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/stripe")>();
  const { default: StripeCls } = await import("stripe");
  const real = new StripeCls("sk_test_pilot_fixture_not_real");
  const fake = {
    webhooks: real.webhooks,
    prices: {
      retrieve: async (id: string) => {
        const p = st.prices.get(id);
        if (!p) throw new Error("fixture: no such price");
        return p;
      },
    },
    customers: { create: async () => ({ id: `cus_${st.run}_${++st.seq}` }) },
    checkout: {
      sessions: {
        create: async (params: any) => {
          const id = `cs_${st.run}_${++st.seq}`;
          const subId = `sub_${st.run}_${st.seq}`;
          const priceId = params.line_items[0].price as string;
          const session = {
            id,
            object: "checkout.session",
            mode: params.mode,
            status: "open",
            livemode: false,
            customer: params.customer,
            subscription: subId,
            metadata: params.metadata,
            managed_payments: { enabled: true },
            url: `https://checkout.stripe.test/c/${id}`,
            currency: "cad",
            customer_details: null,
          };
          st.sessions.set(id, session);
          st.subs.set(subId, {
            id: subId,
            object: "subscription",
            livemode: false,
            status: "incomplete",
            customer: params.customer,
            trial_end: null,
            metadata: { parentId: params.metadata.parentId },
            items: { data: [{ price: st.prices.get(priceId) }] },
          });
          return session;
        },
      },
    },
    checkoutRetrieve: null,
    subscriptions: {
      retrieve: async (id: string) => {
        if (st.failSubRetrieve) throw new Error("fixture: transient Stripe failure");
        const s = st.subs.get(id);
        if (!s) throw new Error("fixture: no such subscription");
        return s;
      },
    },
  };
  // Session retrieve is authoritative in the handler, so it reads the same stub state.
  (fake.checkout.sessions as any).retrieve = async (id: string) => st.sessions.get(id);
  return { ...actual, getStripe: () => fake as unknown as ReturnType<typeof actual.getStripe> };
});

// The signed-in parent for the pilot's account-bound routes. Set per step, like a browser session.
const auth = vi.hoisted(() => ({ parentId: null as string | null }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  currentParentId: async () => auth.parentId,
}));

const DB_URL = process.env.PILOT_DATABASE_URL ?? "";
const dbOk = /^postgres(ql)?:\/\/[^@]*@(localhost|127\.0\.0\.1):\d+\/reading_pilot/.test(DB_URL);
const SECRET = "whsec_fixture_not_real";
const RUN = st.run;
const OUT = path.join(process.cwd(), ".outbox");

let SIGNUP: (r: Request) => Promise<Response>;
let VERIFY: (r: Request) => Promise<Response>;
let PROFILE: (r: Request) => Promise<Response>;
let APPLY: (r: Request) => Promise<Response>;
let WEBHOOK: (r: Request) => Promise<Response>;
let dispatchDue: (now?: Date) => Promise<any[]>;
let dbm: any;
let schemaM: any;
let eqFn: any;
let realStripe: any;
let fetchSpy: ReturnType<typeof vi.spyOn>;
let clock = Math.floor(Date.UTC(2026, 11, 14, 12, 0) / 1000);

const all = [true, true, true, true, true];
const post = (fn: (r: Request) => Promise<Response>, body: unknown) =>
  fn(new Request("http://test/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

beforeAll(async () => {
  if (!dbOk) return;
  Object.assign(process.env, {
    DATABASE_URL: DB_URL,
    SITE_STAGING: "0",
    PILOT_MODE: "1",
    SESSION_SECRET: "pilot-webhook-session-secret-not-real-0123456789",
    PAID_SIGNUP_COUNTRIES: "CA",
    PILOT_MANAGED_SANDBOX_APPROVED: "1",
    STRIPE_SECRET_KEY: "sk_test_pilot_fixture_not_real",
    STRIPE_WEBHOOK_SECRET: SECRET,
    STRIPE_PRODUCT_ID: "prod_fixture",
    STRIPE_PRICE_MONTHLY_CAD: "price_fixture_monthly_cad",
    STRIPE_PRICE_ANNUAL_CAD: "price_fixture_annual_cad",
    APP_URL: "http://localhost:3000",
    STORY_BANK: "fixture", // synthetic, approved test bank only (the real candidates are not approved)
  });
  delete process.env.PILOT_CHECKOUT_CURRENCIES;
  const { default: StripeCls } = await import("stripe");
  realStripe = new StripeCls("sk_test_pilot_fixture_not_real");
  st.prices.set("price_fixture_monthly_cad", {
    id: "price_fixture_monthly_cad", object: "price", active: true, currency: "cad", unit_amount: 1000, type: "recurring",
    recurring: { interval: "month", interval_count: 1 }, product: "prod_fixture",
  });
  st.prices.set("price_fixture_annual_cad", {
    id: "price_fixture_annual_cad", object: "price", active: true, currency: "cad", unit_amount: 10000, type: "recurring",
    recurring: { interval: "year", interval_count: 1 }, product: "prod_fixture",
  });
  ({ POST: SIGNUP } = await import("../src/app/api/signup/route"));
  ({ POST: VERIFY } = await import("../src/app/api/placement/verify/route"));
  ({ POST: PROFILE } = await import("../src/app/api/pilot/profile/route"));
  ({ POST: APPLY } = await import("../src/app/api/pilot/placement/apply/route"));
  ({ POST: WEBHOOK } = await import("../src/app/api/stripe/webhook/route"));
  ({ dispatchDue } = await import("../src/lib/routine"));
  dbm = await import("../src/lib/db");
  schemaM = await import("../src/lib/db/schema");
  ({ eq: eqFn } = await import("drizzle-orm"));
  // No network: any fetch from this test is a failure.
  fetchSpy = vi.spyOn(globalThis, "fetch");
});

// ---- helpers -------------------------------------------------------------

/** The reading check for one child draft. The caller sets the signed-in parent first. */
function checkChild(childId: string) {
  return post(VERIFY, { marks: { 1: all, 6: [false, false] }, childId });
}

/** Owner pilot order, after a verified trial: profile draft, then the bound reading check, then apply. */
async function placeChild(f: { parentId: string }, name = "Sam (fixture)") {
  auth.parentId = f.parentId;
  try {
    const made = await post(PROFILE, { firstName: name, age: 6, pronouns: "they", interests: [] });
    expect(made.status, "profile after entitlement").toBe(200);
    const childId = (await made.json()).childId as string;
    const check = await post(VERIFY, { marks: { 1: all, 6: [false, false] }, childId });
    expect(check.status, "reading check bound to this child").toBe(200);
    const token = (await check.json()).token as string;
    const applied = await post(APPLY, { childId, token });
    expect(applied.status, "placement applied").toBe(200);
    return childId;
  } finally {
    auth.parentId = null;
  }
}

const uniqueEmail = (tag: string) => `pilot-wh-${tag}-${Math.random().toString(36).slice(2, 9)}@example.invalid`;

async function signupCA(tag: string, plan: "monthly" | "annual") {
  const email = uniqueEmail(tag);
  const res = await post(SIGNUP, {
    email,
    firstName: "Pat",
    deliveryTime: "19:30",
    timezone: "America/Vancouver",
    consent: true,
    country: "CA",
    plan,
    billing: { country: "CA", region: "ON" },
  });
  expect(res.status, `signup ${tag}`).toBe(200);
  const session = [...st.sessions.values()].pop();
  const parent = await dbm.db.query.parents.findFirst({ where: eqFn(schemaM.parents.email, email) });
  return { email, parentId: parent.id as string, session, subId: session.subscription as string, customer: session.customer as string };
}

function completeCheckout(session: any, billing = { country: "CA", state: "ON" }) {
  session.status = "complete";
  session.customer_details = { address: { country: billing.country, state: billing.state } };
  // Stripe creates the subscription in trialing when a trial checkout completes.
  setSub(session.subscription, { status: "trialing", trial_end: Math.floor(DAY(14).getTime() / 1000) });
}

function setSub(subId: string, patch: Record<string, unknown>) {
  Object.assign(st.subs.get(subId), patch);
}

/** Builds a Stripe event. Times increase unless the caller sets one (for out-of-order tests). */
function event(type: string, object: Record<string, unknown>, created?: number, id?: string) {
  return { id: id ?? `evt_${RUN}_${++st.seq}`, object: "event", api_version: "2025-01-01", created: created ?? ++clock, livemode: false, type, data: { object }, request: null, pending_webhooks: 1 };
}

async function send(ev: any) {
  const payload = JSON.stringify(ev);
  const signature = realStripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  const res = await WEBHOOK(new Request("http://test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": signature, "content-type": "application/json" }, body: payload }));
  return { status: res.status, body: await res.json() };
}

const parentStatus = async (parentId: string) => (await dbm.db.query.parents.findFirst({ where: eqFn(schemaM.parents.id, parentId) })).subscriptionStatus as string;

const sanitize = (e: string) => e.replace(/[^a-z0-9]/gi, "_");
/** Counts this family's outbox emails: welcome (no PDF) and routine (with a PDF attachment). */
function outboxFor(email: string) {
  const files = fs.existsSync(OUT) ? fs.readdirSync(OUT) : [];
  const key = sanitize(email);
  const htmls = files.filter((f) => f.endsWith(`-${key}.html`));
  const pdfs = files.filter((f) => f.endsWith(".pdf") && f.includes(`-${key}-`));
  const routine = htmls.filter((h) => pdfs.some((p) => p.startsWith(h.slice(0, -5) + "-")));
  return { welcome: htmls.length - routine.length, routine: routine.length, pdfs: pdfs.map((p) => path.join(OUT, p)) };
}

// The nightly dispatch runs at Vancouver 20:00 / New York 23:00 on 14 Dec; each day after is +24h.
const DAY = (n: number) => new Date(Date.UTC(2026, 11, 15, 4, 0) + n * 86_400_000);

// ---- scenario ------------------------------------------------------------

describe.skipIf(!dbOk)("pilot webhooks through the real routes, disposable Postgres", () => {
  const family: Record<string, any> = {};

  it("A. checkout confirmed from Stripe: trial entitlement, welcome once, replay and stale events do nothing", async () => {
    const f = (family.A = await signupCA("a", "monthly"));
    expect(await parentStatus(f.parentId)).toBe("none");
    completeCheckout(f.session);
    const checkoutEvt = event("checkout.session.completed", f.session);
    const first = await send(checkoutEvt);
    expect(first).toEqual({ status: 200, body: expect.objectContaining({ received: true, outcome: "applied", status: "trialing" }) });
    expect(await parentStatus(f.parentId)).toBe("trialing");
    expect(outboxFor(f.email).welcome).toBe(1);

    const replay = await send(checkoutEvt);
    expect(replay.body.outcome).toBe("duplicate");
    expect(outboxFor(f.email).welcome).toBe(1);

    setSub(f.subId, { status: "trialing", trial_end: Math.floor(DAY(14).getTime() / 1000) });
    const upd = await send(event("customer.subscription.updated", st.subs.get(f.subId)));
    expect(upd.body.outcome).toBe("applied");

    // An event older than the last applied one for the same subscription is skipped.
    const stale = await send(event("customer.subscription.updated", st.subs.get(f.subId), clock - 500));
    expect(stale.body.outcome).toBe("stale-skipped");
    expect(outboxFor(f.email).welcome).toBe(1);
  });

  it("B. out-of-order: a subscription event before checkout does not entitle; checkout then does", async () => {
    const f = (family.B = await signupCA("b", "annual"));
    setSub(f.subId, { status: "trialing", trial_end: Math.floor(DAY(14).getTime() / 1000) });
    const early = await send(event("customer.subscription.updated", st.subs.get(f.subId)));
    expect(early.body).toMatchObject({ outcome: "held", reason: "not-confirmed" });
    expect(await parentStatus(f.parentId)).toBe("none");

    completeCheckout(f.session);
    const late = await send(event("checkout.session.completed", f.session));
    expect(late.body).toMatchObject({ outcome: "applied", status: "trialing" });
    expect(await parentStatus(f.parentId)).toBe("trialing");
  });

  it("C. cancel before the first charge: the subscription ends during the trial and no routine is sent", async () => {
    const f = (family.C = await signupCA("c", "monthly"));
    completeCheckout(f.session);
    await send(event("checkout.session.completed", f.session));
    setSub(f.subId, { status: "canceled" });
    const cancelled = await send(event("customer.subscription.deleted", st.subs.get(f.subId)));
    expect(cancelled.body).toMatchObject({ outcome: "applied", status: "canceled" });
    expect(await parentStatus(f.parentId)).toBe("canceled");
  });

  it("D. conversion at the end of the trial: an invoice paid moves the subscription to active and keeps the routine", async () => {
    const f = (family.D = await signupCA("d", "monthly"));
    completeCheckout(f.session);
    await send(event("checkout.session.completed", f.session));
    setSub(f.subId, { status: "active", trial_end: null });
    const paid = await send(event("invoice.paid", { id: "in_fixture_d", subscription: f.subId }));
    expect(paid.body).toMatchObject({ outcome: "applied", status: "active" });
    expect(await parentStatus(f.parentId)).toBe("active");
  });

  it("E. renewal retry: a failed renewal keeps entitlement while Stripe retries; a final failure removes it", async () => {
    const f = (family.E = await signupCA("e", "annual"));
    completeCheckout(f.session);
    await send(event("checkout.session.completed", f.session));
    setSub(f.subId, { status: "active" });
    await send(event("invoice.paid", { id: "in_fixture_e1", subscription: f.subId }));

    setSub(f.subId, { status: "past_due" });
    const failed = await send(event("invoice.payment_failed", { id: "in_fixture_e2", subscription: f.subId }));
    expect(failed.body).toMatchObject({ outcome: "applied", status: "past_due" });
    expect(await parentStatus(f.parentId)).toBe("past_due");

  });

  it("F. a billing location that does not match the signup country is never entitled", async () => {
    const f = (family.F = await signupCA("f", "monthly"));
    completeCheckout(f.session, { country: "US", state: "NY" });
    const res = await send(event("checkout.session.completed", f.session));
    expect(res.body).toMatchObject({ outcome: "held", reason: "billing: billing-country-mismatch" });
    expect(await parentStatus(f.parentId)).toBe("none");
  });

  it("G. a session that is not Managed is held and not entitled", async () => {
    const f = (family.G = await signupCA("g", "monthly"));
    completeCheckout(f.session);
    f.session.managed_payments = { enabled: false };
    const res = await send(event("checkout.session.completed", f.session));
    expect(res.body).toMatchObject({ outcome: "held", reason: "managed-not-enabled" });
    expect(await parentStatus(f.parentId)).toBe("none");
  });

  it("H. a price that drifted from the approved amount is held", async () => {
    const f = (family.H = await signupCA("h", "monthly"));
    completeCheckout(f.session);
    st.subs.get(f.subId).items.data[0].price = { ...st.prices.get("price_fixture_monthly_cad"), unit_amount: 1100 };
    const res = await send(event("checkout.session.completed", f.session));
    expect(res.body.outcome).toBe("held");
    expect(String(res.body.reason)).toMatch(/price-drift/);
    expect(await parentStatus(f.parentId)).toBe("none");
    st.subs.get(f.subId).items.data[0].price = st.prices.get("price_fixture_monthly_cad");
  });

  it("I. a subscription on a different Stripe customer is held", async () => {
    const f = (family.I = await signupCA("i", "monthly"));
    completeCheckout(f.session);
    setSub(f.subId, { customer: "cus_someone_else" });
    const res = await send(event("checkout.session.completed", f.session));
    expect(res.body).toMatchObject({ outcome: "held", reason: "customer-mismatch" });
    expect(await parentStatus(f.parentId)).toBe("none");
  });

  it("J. a transient Stripe failure releases the claim, so the retried event is applied", async () => {
    const f = (family.J = await signupCA("j", "monthly"));
    completeCheckout(f.session);
    const ev = event("checkout.session.completed", f.session);
    st.failSubRetrieve = true;
    await expect(send(ev)).rejects.toThrow(/transient/);
    st.failSubRetrieve = false;
    const claimed = await dbm.db.query.pilotProcessedEvents.findFirst({ where: eqFn(schemaM.pilotProcessedEvents.eventId, ev.id) });
    expect(claimed).toBeUndefined();
    const retry = await send(ev);
    expect(retry.body).toMatchObject({ outcome: "applied", status: "trialing" });
  });

  it("K. a live-mode event and a bad signature are refused before anything is written", async () => {
    const live = { ...event("customer.subscription.updated", {}), livemode: true };
    const payload = JSON.stringify(live);
    const sig = realStripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
    const res = await WEBHOOK(new Request("http://test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": sig }, body: payload }));
    expect(res.status).toBe(400);
    const bad = await WEBHOOK(new Request("http://test/api/stripe/webhook", { method: "POST", headers: { "stripe-signature": "t=1,v1=nope" }, body: "{}" }));
    expect(bad.status).toBe(400);
  });

  it("L. nightly dispatch: entitled families get exactly one PDF email per day; grace and final cancel are honoured", async () => {
    const [A, B, C, F, D, E] = ["A", "B", "C", "F", "D", "E"].map((k) => family[k]);
    // Owner pilot order: each entitled family places its child after the trial is confirmed, before any book.
    for (const f of [A, B, D, E]) await placeChild(f);

    // Day 1. A and B are trialing, D is active, E is past_due (Stripe retrying: still entitled). C and F are not.
    await dispatchDue(DAY(0));
    expect({ A: outboxFor(A.email).routine, B: outboxFor(B.email).routine, C: outboxFor(C.email).routine, F: outboxFor(F.email).routine, D: outboxFor(D.email).routine, E: outboxFor(E.email).routine })
      .toEqual({ A: 1, B: 1, C: 0, F: 0, D: 1, E: 1 });

    // Same day again: no duplicate.
    await dispatchDue(DAY(0));
    expect(outboxFor(A.email).routine).toBe(1);

    // The routine PDF is a real PDF, written only to the local outbox.
    const pdf = outboxFor(A.email).pdfs[0];
    expect(pdf).toBeTruthy();
    expect(fs.readFileSync(pdf).subarray(0, 4).toString()).toBe("%PDF");

    // Day 2. Still retrying for E, so E gets one more.
    await dispatchDue(DAY(1));
    expect({ A: outboxFor(A.email).routine, B: outboxFor(B.email).routine, D: outboxFor(D.email).routine, E: outboxFor(E.email).routine })
      .toEqual({ A: 2, B: 2, D: 2, E: 2 });

    // Stripe gives up on E's renewal: the subscription becomes unpaid, which maps to canceled.
    setSub(E.subId, { status: "unpaid" });
    const gaveUp = await send(event("customer.subscription.updated", st.subs.get(E.subId)));
    expect(gaveUp.body).toMatchObject({ outcome: "applied", status: "canceled" });

    // Day 3. E gets nothing more; the others keep their daily routine.
    await dispatchDue(DAY(2));
    expect({ A: outboxFor(A.email).routine, D: outboxFor(D.email).routine, E: outboxFor(E.email).routine })
      .toEqual({ A: 3, D: 3, E: 2 });
  }, 120_000);

  it("N. before checkout confirms, the child routes refuse: no profile, no check, no child row", async () => {
    const f = await signupCA("n", "monthly");
    expect(await parentStatus(f.parentId)).toBe("none");
    auth.parentId = f.parentId;
    try {
      expect((await post(PROFILE, { firstName: "Sam (fixture)", age: 6, pronouns: "they", interests: [] })).status).toBe(403);
      expect((await post(VERIFY, { marks: { 1: all, 6: [false, false] }, childId: "00000000-0000-4000-8000-000000000001" })).status).toBe(403);
    } finally {
      auth.parentId = null;
    }
    const kids = await dbm.db.query.children.findMany({ where: eqFn(schemaM.children.parentId, f.parentId) });
    expect(kids).toHaveLength(0);
  });

  it("O. a cancelled family cannot place a child, and the child routes refuse", async () => {
    const f = await signupCA("o", "monthly");
    completeCheckout(f.session);
    await send(event("checkout.session.completed", f.session));
    setSub(f.subId, { status: "canceled" });
    await send(event("customer.subscription.deleted", st.subs.get(f.subId)));
    auth.parentId = f.parentId;
    try {
      expect((await post(PROFILE, { firstName: "Sam (fixture)", age: 6, pronouns: "they", interests: [] })).status).toBe(403);
    } finally {
      auth.parentId = null;
    }
  });

  it("P. a reading check is bound to one parent and child, expires, and applies once", async () => {
    const owner = await signupCA("p", "monthly");
    completeCheckout(owner.session);
    await send(event("checkout.session.completed", owner.session));
    const other = await signupCA("p2", "annual");
    completeCheckout(other.session);
    await send(event("checkout.session.completed", other.session));

    auth.parentId = owner.parentId;
    const made = await post(PROFILE, { firstName: "Sam (fixture)", age: 6, pronouns: "they", interests: [] });
    const childId = (await made.json()).childId as string;
    const token = (await (await checkChild(childId)).json()).token as string;
    auth.parentId = other.parentId;
    const otherChild = (await (await post(PROFILE, { firstName: "Alex (fixture)", age: 7, pronouns: "he", interests: [] })).json()).childId as string;
    // Another family's child with this token: refused, and nothing is applied.
    expect((await post(APPLY, { childId: otherChild, token })).status).toBe(400);
    expect((await dbm.db.query.children.findFirst({ where: eqFn(schemaM.children.id, otherChild) })).placementVerifiedAt).toBeNull();

    auth.parentId = owner.parentId;
    expect((await post(APPLY, { childId, token })).status).toBe(200);
    // Replay of the same token for the same child: refused, the level is not changed again.
    expect((await post(APPLY, { childId, token })).status).toBe(409);
    auth.parentId = null;

    // An expired token (more than two hours old) is refused.
    const late = await signupCA("p3", "monthly");
    completeCheckout(late.session);
    await send(event("checkout.session.completed", late.session));
    auth.parentId = late.parentId;
    const lateChild = (await (await post(PROFILE, { firstName: "Robin (fixture)", age: 5, pronouns: "they", interests: [] })).json()).childId as string;
    const lateToken = (await (await checkChild(lateChild)).json()).token as string;
    vi.setSystemTime(Date.now() + 3 * 3_600_000);
    try {
      expect((await post(APPLY, { childId: lateChild, token: lateToken })).status).toBe(400);
    } finally {
      vi.useRealTimers();
      auth.parentId = null;
    }
  });

  it("Q. books and sends stay withheld until the placement is applied, and no answers are kept", async () => {
    const f = await signupCA("q", "monthly");
    completeCheckout(f.session);
    await send(event("checkout.session.completed", f.session));
    auth.parentId = f.parentId;
    // Favourite things, special people and pets are not part of the pilot profile: refused.
    expect((await post(PROFILE, { firstName: "Sam (fixture)", age: 6, pronouns: "they", interests: [], favouriteThings: "dinosaurs" })).status).toBe(400);
    const childId = (await (await post(PROFILE, { firstName: "Sam (fixture)", age: 6, pronouns: "they", interests: [] })).json()).childId as string;
    auth.parentId = null;

    await dispatchDue(DAY(0));
    expect(outboxFor(f.email).routine).toBe(0);

    auth.parentId = f.parentId;
    const checked = await checkChild(childId);
    expect((await post(APPLY, { childId, token: (await checked.json()).token })).status).toBe(200);
    auth.parentId = null;
    const kid = await dbm.db.query.children.findFirst({ where: eqFn(schemaM.children.id, childId) });
    expect(kid).toMatchObject({ placement: null, favouriteThings: null, specialPeople: [], pets: [] });
    expect(kid.placementVerifiedAt).toBeInstanceOf(Date);

    await dispatchDue(DAY(0));
    expect(outboxFor(f.email).routine).toBe(1);
  });

  it("M. no public writes and no network: nothing was fetched, and the public folder is unchanged", () => {
    expect(fetchSpy).not.toHaveBeenCalled();
    const pub = path.join(process.cwd(), "public");
    if (fs.existsSync(pub)) {
      expect(fs.readdirSync(pub).filter((f) => f.endsWith(".pdf"))).toEqual([]);
    }
  });
});
