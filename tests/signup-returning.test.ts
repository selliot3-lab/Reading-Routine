/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Production signup for a returning parent (needs PILOT_DATABASE_URL, a disposable database). Real route, Stripe
 * not configured (the no-Stripe path runs and only the welcome email is captured). The route must never delete or
 * change existing children; an unproven owner gets nothing written.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { signPlacement } from "@/lib/placementToken";

const st = vi.hoisted(() => ({ who: null as string | null, mail: [] as any[] }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  currentParentId: async () => st.who,
  createLoginLink: async () => "https://app.example.invalid/auth/verify?t=fixture",
}));
vi.mock("@/lib/email", () => ({ sendEmail: async (m: any) => void st.mail.push(m) }));

const DB_URL = process.env.PILOT_DATABASE_URL ?? "";
const dbOk = /^postgres(ql)?:\/\/[^@]*@(localhost|127\.0\.0\.1):\d+\/reading_pilot/.test(DB_URL);
const run = Math.random().toString(36).slice(2, 8);
let H: any;

const body = (email: string, children: any[]) => ({
  email,
  firstName: "Parent",
  deliveryTime: "18:00",
  timezone: "America/Toronto",
  consent: true,
  country: "CA",
  children,
});
const kid = (name: string, token = "") => ({
  firstName: name,
  age: 6,
  pronouns: "they",
  interests: ["animals"],
  favouriteThings: null,
  specialPeople: [],
  pets: [],
  placementToken: token,
});
const post = (b: unknown) => H.POST(new Request("https://app.example.invalid/api/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }));

beforeAll(async () => {
  if (!dbOk) return;
  Object.assign(process.env, {
    DATABASE_URL: DB_URL,
    SITE_STAGING: "0",
    PILOT_MODE: "0",
    APP_URL: "https://app.example.invalid",
    SESSION_SECRET: "signup-returning-session-secret-not-real-0123456789",
    PAID_SIGNUP_COUNTRIES: "CA",
  });
  delete process.env.STRIPE_SECRET_KEY;
  const dbm = await import("@/lib/db");
  const drizzle = await import("drizzle-orm");
  H = { db: dbm.db, schema: dbm.schema, eq: drizzle.eq, POST: (await import("@/app/api/signup/route")).POST };
});

const fresh = { token: signPlacement({ status: "stopped", level: 2 }, "signup-returning-session-secret-not-real-0123456789", Date.now()) };

describe.skipIf(!dbOk)("returning-parent signup never deletes or changes existing children", () => {
  let parentId: string;
  let kidIds: string[];
  const email = `returning-${run}@example.invalid`;

  it("setup: a cancelled family with two children and prior routines", async () => {
    const [p] = await H.db.insert(H.schema.parents).values({ email, firstName: "Original", deliveryTime: "07:00", timezone: "UTC", country: "CA", consentAt: new Date(), subscriptionStatus: "canceled" }).returning();
    parentId = p.id;
    const ks = await H.db.insert(H.schema.children).values([
      { parentId, firstName: "Ada", level: 5, levelStartedAt: "2026-12-01", bookCursor: 3, interests: ["animals"] },
      { parentId, firstName: "Ben", level: 9, levelStartedAt: "2026-12-01", bookCursor: 7, interests: ["music"] },
    ]).returning();
    kidIds = ks.map((k: any) => k.id);
    await H.db.insert(H.schema.routines).values({ childId: kidIds[0], forDate: "2026-12-10", level: 5, token: `ret-${run}-1`, status: "sent" });
  });

  it("signed out: refused, and nothing about the account changes", async () => {
    st.who = null;
    const res = await post(body(email, [kid("Mallory", fresh.token)]));
    expect(res.status).toBe(403);
    const j = await res.json();
    expect(j.reason).toBe("sign-in-required");
    const p = await H.db.query.parents.findFirst({ where: H.eq(H.schema.parents.id, parentId) });
    expect(p.firstName).toBe("Original");
    expect(p.deliveryTime).toBe("07:00");
    const ks = await H.db.query.children.findMany({ where: H.eq(H.schema.children.parentId, parentId) });
    expect(ks.map((k: any) => k.firstName).sort()).toEqual(["Ada", "Ben"]);
  });

  it("signed in as another family: refused, nothing changes", async () => {
    const [other] = await H.db.insert(H.schema.parents).values({ email: `other-${run}@example.invalid`, deliveryTime: "07:00", timezone: "UTC", country: "CA", consentAt: new Date() }).returning();
    st.who = other.id;
    const res = await post(body(email, []));
    expect(res.status).toBe(403);
    st.who = null;
  });

  it("signed in as the owner: children and progress are kept; the form's children are not added or deleted", async () => {
    st.who = parentId;
    const res = await post(body(email, [kid("Intruder", fresh.token)]));
    expect(res.status).toBe(200);
    const ks = await H.db.query.children.findMany({ where: H.eq(H.schema.children.parentId, parentId) });
    expect(ks.map((k: any) => k.firstName).sort()).toEqual(["Ada", "Ben"]);
    const ada = ks.find((k: any) => k.firstName === "Ada");
    const ben = ks.find((k: any) => k.firstName === "Ben");
    expect([ada.level, ada.bookCursor, ben.level, ben.bookCursor]).toEqual([5, 3, 9, 7]);
    expect(ada.id).toBe(kidIds[0]);
    const routines = await H.db.query.routines.findMany({ where: H.eq(H.schema.routines.childId, kidIds[0]) });
    expect(routines).toHaveLength(1);
    st.who = null;
  });

  it("a brand-new family still gets its children from the form, with the verified level", async () => {
    const fresh = `fresh-${run}@example.invalid`;
    const token = signPlacement({ status: "stopped", level: 4 }, process.env.SESSION_SECRET!, Date.now());
    const res = await post(body(fresh, [kid("Cy", token)]));
    expect(res.status).toBe(200);
    const p = await H.db.query.parents.findFirst({ where: H.eq(H.schema.parents.email, fresh) });
    const ks = await H.db.query.children.findMany({ where: H.eq(H.schema.children.parentId, p.id) });
    expect(ks.map((k: any) => [k.firstName, k.level])).toEqual([["Cy", 4]]);
  });

  it("a returning family with no children may add them only when signed in as that parent", async () => {
    const [noKids] = await H.db.insert(H.schema.parents).values({ email: `nokids-${run}@example.invalid`, deliveryTime: "07:00", timezone: "UTC", country: "CA", consentAt: new Date() }).returning();
    st.who = null;
    expect((await post(body(noKids.email, [kid("Dee", fresh.token)]))).status).toBe(403);
    st.who = noKids.id;
    const token = signPlacement({ status: "stopped", level: 2 }, process.env.SESSION_SECRET!, Date.now());
    expect((await post(body(noKids.email, [kid("Dee", token)]))).status).toBe(200);
    const ks = await H.db.query.children.findMany({ where: H.eq(H.schema.children.parentId, noKids.id) });
    expect(ks.map((k: any) => k.firstName)).toEqual(["Dee"]);
    st.who = null;
  });
});
