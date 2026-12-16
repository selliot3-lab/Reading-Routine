/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Production-mode protocol fixture (needs PILOT_DATABASE_URL, a disposable database). Pilot mode is OFF here.
 * The private object store is replaced by a fixture URL that is not a real host. The test proves: the book
 * route needs a signed-in, entitled owner; it only redirects to the private store (no PDF bytes from the app);
 * the local pilot disk is refused; and the pilot local endpoint is not reachable.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

const st = vi.hoisted(() => ({ who: null as string | null }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  currentParentId: async () => st.who,
}));
// Fixture for the private store protocol: signed, short-lived, on a host that is not the app.
vi.mock("@/lib/books/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/books/storage")>()),
  booksStorageConfigured: () => true,
  signedBookUrl: async ({ key, seconds }: { key: string; seconds: number }) =>
    `https://private-store.invalid/object/${key}?X-Fixture-Signature=fixture&X-Fixture-Expires=${seconds}`,
}));

const DB_URL = process.env.PILOT_DATABASE_URL ?? "";
const dbOk = /^postgres(ql)?:\/\/[^@]*@(localhost|127\.0\.0\.1):\d+\/reading_pilot/.test(DB_URL);
const run = Math.random().toString(36).slice(2, 8);
let H: any;

beforeAll(async () => {
  if (!dbOk) return;
  Object.assign(process.env, {
    DATABASE_URL: DB_URL,
    SITE_STAGING: "0",
    PILOT_MODE: "0",
    APP_URL: "https://app.example.invalid",
    SESSION_SECRET: "production-protocol-session-secret-not-real-0123456789",
    BOOKS_STORAGE: "local", // set on purpose: production must refuse the pilot disk anyway
    BOOKS_LOCAL_DIR: "/var/tmp/rr-should-never-be-used",
  });
  const dbm = await import("@/lib/db");
  const drizzle = await import("drizzle-orm");
  H = {
    sql: drizzle.sql,
    db: dbm.db,
    schema: dbm.schema,
    eq: drizzle.eq,
    book: (await import("@/app/b/[token]/route")).GET,
    local: (await import("@/app/api/pilot/books-local/[...key]/route")).GET,
    links: await import("@/lib/books/links"),
    localStore: await import("@/lib/books/localStore"),
  };
  const [owner] = await H.db
    .insert(H.schema.parents)
    .values({
      email: `prod-${run}@example.invalid`,
      deliveryTime: "00:00",
      timezone: "UTC",
      country: "CA",
      consentAt: new Date(),
      stripeCustomerId: `cus_prod_${run}`,
      stripeSubscriptionId: `sub_prod_${run}`,
      subscriptionStatus: "active",
    })
    .returning();
  const [child] = await H.db
    .insert(H.schema.children)
    .values({ parentId: owner.id, firstName: "Prod", interests: [], level: 1, levelStartedAt: "2026-12-14" })
    .returning();
  const token = `prodtoken${run}`;
  // Fixture kind, never in the nightly sequence. Earlier runs' nightly fixture rows are removed first.
  await H.db.delete(H.schema.bookFiles).where(H.sql`${H.schema.bookFiles.bookId} like 'prod%'`);
  await H.db.insert(H.schema.bookFiles).values({
    bookId: `prod${run}-001`, kind: "fixture", week: null, night: null, title: "Production fixture", pdfPath: "x",
    storageKey: `books/prod${run}-001.pdf`, sha256: "0".repeat(64), bytes: 1,
  });
  await H.db.insert(H.schema.routines).values({
    childId: child.id, forDate: "2026-12-14", level: 1, token, bookId: `prod${run}-001`, status: "sent",
  });
  H.owner = owner;
  H.token = token;
  H.bookId = `prod${run}-001`;
});

describe.skipIf(!dbOk)("production book protocol (pilot mode off, private store fixture)", () => {
  const url = () => H.links.bookLink(H.token, H.bookId);
  const get = (u: string) => H.book(new Request(u), { params: Promise.resolve({ token: H.token }) });

  it("pilot disk is refused in production configuration", () => {
    expect(H.localStore.localBookStoreDir()).toBeNull();
  });

  it("emailed link alone is refused (no session)", async () => {
    st.who = null;
    const res = await get(url());
    expect(res.status).toBe(403);
  });

  it("entitled owner, signed in: redirected to a short-lived private-store URL, no bytes from the app", async () => {
    st.who = H.owner.id;
    const res = await get(url());
    expect(res.status).toBe(302);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.host).toBe("private-store.invalid"); // the private store, not this app
    expect(loc.searchParams.get("X-Fixture-Expires")).toBeTruthy();
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("cancelled owner is refused in production", async () => {
    await H.db.update(H.schema.parents).set({ subscriptionStatus: "canceled" }).where(H.eq(H.schema.parents.id, H.owner.id));
    st.who = H.owner.id;
    expect((await get(url())).status).toBe(403);
    await H.db.update(H.schema.parents).set({ subscriptionStatus: "past_due" }).where(H.eq(H.schema.parents.id, H.owner.id));
    expect((await get(url())).status).toBe(403); // production entitlement is trialing/active only
    await H.db.update(H.schema.parents).set({ subscriptionStatus: "active" }).where(H.eq(H.schema.parents.id, H.owner.id));
  });

  it("the pilot local endpoint is not reachable in production", async () => {
    const res = await H.local(new Request("https://app.example.invalid/api/pilot/books-local/books/x.pdf?e=1&s=x"), {
      params: Promise.resolve({ key: ["books", "x.pdf"] }),
    });
    expect(res.status).toBe(404);
  });
});
