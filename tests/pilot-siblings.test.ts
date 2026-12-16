/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Integration run, real routes and dispatch, against a disposable Postgres (needs PILOT_DATABASE_URL).
 * Replaced: sign-in (a switchable parent) and outgoing email (captured). Everything else is the real code:
 * the pilot profile API, the placement apply API, the account actions, the nightly dispatch and the book
 * download route. Book catalogue and PDF bytes are synthetic; no private asset is read or written to git.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

const st = vi.hoisted(() => ({
  run: Math.random().toString(36).slice(2, 8),
  who: null as string | null,
  mail: [] as { to: string; subject: string; html: string }[],
}));

vi.mock("@/lib/email", () => ({
  sendEmail: async (m: any) => {
    st.mail.push({ to: m.to, subject: m.subject, html: m.html });
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  currentParentId: async () => st.who,
  currentParent: async () => (st.who ? (await dbRef.db.query.parents.findFirst({ where: dbRef.eq(dbRef.schema.parents.id, st.who) })) ?? null : null),
}));

const dbRef: any = {};
const DB_URL = process.env.PILOT_DATABASE_URL ?? "";
const dbOk = /^postgres(ql)?:\/\/[^@]*@(localhost|127\.0\.0\.1):\d+\/reading_pilot/.test(DB_URL);
const APP = "http://localhost:3000";
const PDF = Buffer.from(`%PDF-1.4\n% synthetic fixture ${st.run}\n%%EOF\n`);
const PDF_SHA = createHash("sha256").update(PDF).digest("hex");
const STORE = fs.mkdtempSync(path.join(os.tmpdir(), "rr-sibling-store-"));
const DAY1 = Date.UTC(2026, 11, 14, 12, 0);
const DAY = 86_400_000;

let H: any; // loaded route handlers and modules
let H_SQL: any;
const json = (body: unknown) => new Request(`${APP}/api`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.append(k, v);
  return f;
};

beforeAll(async () => {
  if (!dbOk) return;
  Object.assign(process.env, {
    DATABASE_URL: DB_URL,
    SITE_STAGING: "0",
    PILOT_MODE: "1",
    APP_URL: APP,
    SESSION_SECRET: "pilot-siblings-session-secret-not-real-0123456789",
    STRIPE_SECRET_KEY: "sk_test_siblings_fixture_not_real",
    STRIPE_WEBHOOK_SECRET: "whsec_siblings_fixture_not_real",
    STRIPE_PRICE_MONTHLY_CAD: "price_fixture_monthly_cad",
    STRIPE_PRICE_ANNUAL_CAD: "price_fixture_annual_cad",
    PAID_SIGNUP_COUNTRIES: "CA",
    PILOT_MANAGED_SANDBOX_APPROVED: "1",
    EMAIL_TRANSPORT: "outbox",
    BOOK_DELIVERY: "on",
    BOOKS_STORAGE: "local",
    BOOKS_LOCAL_DIR: STORE,
    STORY_BANK: "fixture", // synthetic, approved test bank only: the real candidates are not approved yet
  });
  delete process.env.PILOT_CHECKOUT_CURRENCIES;
  const dbm = await import("@/lib/db");
  const drizzle = await import("drizzle-orm");
  Object.assign(dbRef, { db: dbm.db, schema: dbm.schema, eq: drizzle.eq });
  H_SQL = drizzle.sql;
  H = {
    db: dbm.db,
    schema: dbm.schema,
    eq: drizzle.eq,
    and: drizzle.and,
    sql: H_SQL,
    profile: (await import("@/app/api/pilot/profile/route")).POST,
    apply: (await import("@/app/api/pilot/placement/apply/route")).POST,
    actions: await import("@/app/account/actions"),
    dispatch: (await import("@/lib/routine")).dispatchDue,
    bookRoute: (await import("@/app/b/[token]/route")).GET,
    localRoute: (await import("@/app/api/pilot/books-local/[...key]/route")).GET,
    links: await import("@/lib/books/links"),
    sign: (await import("@/lib/placementToken")).signPlacement,
    env: (await import("@/lib/env")).env,
  };
  // Synthetic catalogue: 40 nightly books, lessons in groups of four. No real titles or files.
  const rows = Array.from({ length: 40 }, (_, i) => {
    const n = i + 1;
    const id = `${String(n).padStart(3, "0")}`;
    return {
      bookId: `fx${st.run}-${id}`,
      kind: "nightly",
      week: Math.ceil(n / 7),
      night: ((n - 1) % 7) + 1,
      title: `Fixture book ${id}`,
      pdfPath: `Nightly Books/fixture/${id}.pdf`,
      curriculumReference: String(Math.ceil(n / 4)),
      purpose: "Phonics",
      format: "fixture",
      emailSubject: `Your Reading Routine: Fixture ${id}`,
      reviewGate: "",
      storageKey: `books/fx${st.run}-${id}.pdf`,
      sha256: PDF_SHA,
      bytes: PDF.length,
    };
  });
  // Only this disposable database's synthetic rows from earlier runs are removed; real catalogue rows are never matched.
  // Also removes a stale nightly fixture from the production-mode test, which could sort first in the sequence.
  await H.db.delete(H.schema.bookFiles).where(H.sql`${H.schema.bookFiles.bookId} like 'fx%' or ${H.schema.bookFiles.bookId} like 'prod%'`);
  await H.db.insert(H.schema.bookFiles).values(rows);
  fs.mkdirSync(path.join(STORE, "books"), { recursive: true });
  for (const r of rows) fs.writeFileSync(path.join(STORE, r.storageKey), PDF);
  H.books = rows;
});

async function family(label: "a" | "b" | "c", status: string) {
  const email = `${label}-${st.run}@example.invalid`;
  const [parent] = await H.db
    .insert(H.schema.parents)
    .values({
      email,
      firstName: `Parent ${label.toUpperCase()}`,
      deliveryTime: "00:00",
      timezone: "UTC",
      country: "CA",
      consentAt: new Date(),
      stripeCustomerId: `cus_${label}_${st.run}`,
      stripeSubscriptionId: `sub_${label}_${st.run}`,
      subscriptionStatus: status,
      trialEndsAt: null,
    })
    .returning();
  await H.db.insert(H.schema.pilotSubscriptionChecks).values({
    subscriptionId: `sub_${label}_${st.run}`,
    parentId: parent.id,
    priceId: "price_fixture_monthly_cad",
    currency: "cad",
    billingCountry: "CA",
    billingRegion: "ON",
  });
  return parent;
}

/** Real profile API as this parent, then the real placement apply with a token signed for this child. */
async function addAndVerify(parentId: string, firstName: string, level: number) {
  st.who = parentId;
  const created = await H.profile(json({ firstName, interests: ["animals"] }));
  expect(created.status).toBe(200);
  const { childId } = await created.json();
  const token = H.sign({ status: "stopped", level }, H.env.SESSION_SECRET, Date.now(), { parentId, childId });
  const applied = await H.apply(json({ childId, token }));
  expect(applied.status).toBe(200);
  return childId as string;
}

async function kid(id: string) {
  return H.db.query.children.findFirst({ where: H.eq(H.schema.children.id, id) });
}

async function routinesFor(childId: string) {
  return H.db.query.routines.findMany({ where: H.eq(H.schema.routines.childId, childId) });
}

const day = (n: number) => new Date(DAY1 + n * DAY);

describe.skipIf(!dbOk)("integration: siblings, two families, cancellation (real routes, disposable DB)", () => {
  let A: any, B: any, C: any;
  let ada: string, ben: string, cal: string, dee: string, cora: string;

  it("two active families, one cancelled family, each with its own check", async () => {
    A = await family("a", "active");
    B = await family("b", "active");
    C = await family("c", "active");
    ada = await addAndVerify(A.id, "Ada", 3);
    dee = await addAndVerify(B.id, "Dee", 3);
    cora = await addAndVerify(C.id, "Cora", 3);
    expect(new Set([ada, dee, cora]).size).toBe(3);
  });

  it("siblings: second child added under the same family, third stays unplaced", async () => {
    st.who = A.id;
    // Ben: a second sibling is added and verified through the same API.
    ben = await addAndVerify(A.id, "Ben", 5);
    // Cal: added but not checked. A sibling cannot be added again while Cal's check is unfinished.
    const created = await H.profile(json({ firstName: "Cal", interests: [] }));
    expect(created.status).toBe(200);
    cal = (await created.json()).childId;
    const blocked = await H.profile(json({ firstName: "Extra", interests: [] }));
    expect(blocked.status).toBe(409);
    const kids = await H.db.query.children.findMany({ where: H.eq(H.schema.children.parentId, A.id) });
    expect(kids.length).toBe(3);
  });

  it("account edits: each child has its own check, start and story; placement is per child", async () => {
    st.who = A.id;
    await H.actions.setBookPlacement(form({ childId: ada, placementMode: "start" }));
    await H.actions.setBookPlacement(form({ childId: ben, placementMode: "lesson", lesson: "3" }));
    await H.actions.setGrownUpStory(form({ childId: ada, interest: "animals", nickname: "Ada", personal: "on" }));
    // The other families' single children are placed at the start, by their own parents.
    st.who = B.id;
    await H.actions.setBookPlacement(form({ childId: dee, placementMode: "start" }));
    st.who = C.id;
    await H.actions.setBookPlacement(form({ childId: cora, placementMode: "start" }));
    st.who = A.id;
    const a = await kid(ada);
    const b = await kid(ben);
    expect(a!.placementMode).toBe("start");
    expect(b!.placementMode).toBe("lesson");
    expect(a!.storyPersonal).toBe(true);
    expect(b!.storyPersonal).toBe(false);
    expect(a!.level).toBe(3);
    expect(b!.level).toBe(5);
  });

  it("nightly day 1: Ada and Ben each get their own book and story; Cal (unplaced) gets nothing", async () => {
    await H.dispatch(day(0));
    const ra = (await routinesFor(ada)).find((r: any) => r.forDate === "2026-12-14");
    const rb = (await routinesFor(ben)).find((r: any) => r.forDate === "2026-12-14");
    expect(ra?.status).toBe("sent");
    expect(rb?.status).toBe("sent");
    expect(ra!.bookId).toBe(H.books[0].bookId);
    expect(rb!.bookId).not.toBe(ra!.bookId);
    expect((ra!.story as any).storyId).toMatch(/^synthetic-animals-/);
    expect((rb!.story as any).storyId).toMatch(/^synthetic-general-/);
    expect(await routinesFor(cal)).toHaveLength(0);
  });

  it("a paused sibling does not suppress or reset the other", async () => {
    st.who = A.id;
    const before = (await kid(ben))!.bookCursor;
    await H.actions.setBookPaused(form({ childId: ben, paused: "1" }));
    await H.dispatch(day(1));
    const rbPaused = (await routinesFor(ben)).find((r: any) => r.forDate === "2026-12-15");
    const adaDay2 = (await routinesFor(ada)).find((r: any) => r.forDate === "2026-12-15");
    expect(adaDay2?.status).toBe("sent");
    expect(adaDay2!.bookId).toBe(H.books[1].bookId); // Ada moves on to her next book
    expect(rbPaused?.bookId ?? null).toBeNull(); // Ben's book is held while paused
    expect((await kid(ben))!.bookCursor).toBe(before); // and his place is not moved
    await H.actions.setBookPaused(form({ childId: ben, paused: "0" }));
    await H.dispatch(day(2));
    const rbDay3 = (await routinesFor(ben)).find((r: any) => r.forDate === "2026-12-16");
    expect(rbDay3?.bookId).toBeTruthy();
    expect(rbDay3!.bookId).not.toBe((await routinesFor(ben)).find((r: any) => r.forDate === "2026-12-14")!.bookId);
  });

  it("account editing cannot overwrite a sibling, from the same family or another family", async () => {
    st.who = A.id;
    const adaBefore = await kid(ada);
    await H.actions.updateChild(form({ childId: ben, interests: "music", favouriteThings: "drums" }));
    expect((await kid(ada))!.interests).toEqual(adaBefore!.interests);
    expect((await kid(ben))!.favouriteThings).toBe("drums");
    // Another family tries to edit Ada and to place her: nothing changes.
    st.who = B.id;
    await H.actions.updateChild(form({ childId: ada, interests: "space", favouriteThings: "hacked" }));
    await H.actions.setBookPlacement(form({ childId: ada, placementMode: "lesson", lesson: "9" }));
    const adaAfter = await kid(ada);
    expect(adaAfter!.favouriteThings).not.toBe("hacked");
    expect(adaAfter!.placementMode).toBe("start");
    st.who = A.id;
  });

  it("second active family: its own PDF downloads; the first family's does not", async () => {
    // Dee's and Ada's routines from day 1, each with the link that the email carries.
    const deeR = (await routinesFor(dee)).find((r: any) => r.forDate === "2026-12-14")!;
    const adaR = (await routinesFor(ada)).find((r: any) => r.forDate === "2026-12-14")!;
    const linkFor = (r: any) => H.links.bookLink(r.token, r.bookId);
    const get = (url: string) => H.bookRoute(new Request(url), { params: Promise.resolve({ token: new URL(url).pathname.split("/")[2] }) });
    const fetchPdf = async (location: string) => {
      const res = await H.localRoute(new Request(location), { params: Promise.resolve({ key: new URL(location).pathname.split("/").slice(4) }) });
      return { status: res.status, sha: createHash("sha256").update(Buffer.from(await res.arrayBuffer())).digest("hex") };
    };
    // Dee's own link, signed in as B.
    st.who = B.id;
    const own = await get(linkFor(deeR));
    expect(own.status).toBe(302);
    const ownPdf = await fetchPdf(own.headers.get("location")!);
    expect(ownPdf.status).toBe(200);
    expect(ownPdf.sha).toBe(PDF_SHA);
    // Ada's link, signed in as B: refused.
    const other = await get(linkFor(adaR));
    expect(other.status).toBe(403);
    // Signed out: refused.
    st.who = null;
    expect((await get(linkFor(deeR))).status).toBe(403);
    // Ada, signed in as A, downloads her own.
    st.who = A.id;
    const adaOwn = await get(linkFor(adaR));
    expect(adaOwn.status).toBe(302);
    expect((await fetchPdf(adaOwn.headers.get("location")!)).sha).toBe(PDF_SHA);
  });

  it("cancellation: a cancelled family gets no further routines, and its links stop working", async () => {
    const coraDay1 = (await routinesFor(cora)).find((r: any) => r.forDate === "2026-12-14");
    expect(coraDay1?.status).toBe("sent");
    await H.db.update(H.schema.parents).set({ subscriptionStatus: "canceled" }).where(H.eq(H.schema.parents.id, C.id));
    await H.dispatch(day(3));
    expect((await routinesFor(cora)).some((r: any) => r.forDate === "2026-12-17")).toBe(false);
    st.who = C.id;
    const link = H.links.bookLink(coraDay1!.token, coraDay1!.bookId);
    const res = await H.bookRoute(new Request(link), { params: Promise.resolve({ token: coraDay1!.token }) });
    expect(res.status).toBe(403);
    st.who = null;
  });

  it("the same owner's routine after cancellation is refused for that family too", async () => {
    await H.db.update(H.schema.parents).set({ subscriptionStatus: "canceled" }).where(H.eq(H.schema.parents.id, A.id));
    st.who = A.id;
    const adaR = (await routinesFor(ada)).find((r: any) => r.forDate === "2026-12-14")!;
    const res = await H.bookRoute(new Request(H.links.bookLink(adaR.token, adaR.bookId)), { params: Promise.resolve({ token: adaR.token }) });
    expect(res.status).toBe(403);
    st.who = null;
  });
});
