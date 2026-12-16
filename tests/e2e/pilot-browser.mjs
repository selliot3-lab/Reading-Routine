/**
 * Owner pilot browser test. Builds and starts the real app (next start) in pilot mode against an
 * isolated Postgres database and the local Stripe mock, then drives Chromium through three
 * synthetic families: pending (never completes checkout), matching owner (confirmed, placed, with
 * an owner-only preview), and cancelled (confirmed, then cancelled).
 *
 * Run from the repo root:  node tests/e2e/pilot-browser.mjs
 * Needs E2E_DATABASE_URL (an isolated database, already migrated). Nothing here touches live
 * Stripe, Gmail, a deployment or a public route. All emails are .invalid and land in .outbox.
 */
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import postgres from "postgres";
import { startStripeMock } from "./stripe-mock.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = process.cwd();
const APP_PORT = 3100;
const MOCK_PORT = 4402;
const APP = `http://localhost:${APP_PORT}`;
const MOCK = `http://127.0.0.1:${MOCK_PORT}`;
const DB = process.env.E2E_DATABASE_URL ?? "postgres://postgres@localhost:54329/reading_pilot_e2e";
if (!/reading_pilot_e2e/.test(DB)) throw new Error("E2E_DATABASE_URL must name an isolated reading_pilot_e2e database.");

const tag = crypto.randomBytes(3).toString("hex");
const OWNER = `owner-${tag}@example.invalid`;
const PENDING = `pending-${tag}@example.invalid`;
const CANCEL = `cancel-${tag}@example.invalid`;
const sanitise = (e) => e.toLowerCase().replace(/[^a-z0-9]/gi, "_");

const env = {
  ...process.env,
  PILOT_MODE: "1",
  SITE_STAGING: "0",
  DATABASE_URL: DB,
  APP_URL: APP,
  SESSION_SECRET: "e2e-pilot-session-secret-not-real-0123456789abcdef",
  CRON_SECRET: "e2e-cron-not-real-0123456789",
  STRIPE_SECRET_KEY: "sk_test_e2e_not_real_0123456789",
  STRIPE_WEBHOOK_SECRET: "whsec_e2e_not_real_0123456789",
  STRIPE_MOCK_URL: MOCK,
  STRIPE_PRODUCT_ID: "prod_e2e",
  STRIPE_PRICE_MONTHLY_CAD: "price_e2e_monthly_cad",
  STRIPE_PRICE_ANNUAL_CAD: "price_e2e_annual_cad",
  PILOT_MANAGED_SANDBOX_APPROVED: "1",
  PAID_SIGNUP_COUNTRIES: "CA",
  PILOT_OWNER_EMAILS: OWNER,
  EMAIL_TRANSPORT: "outbox",
  NODE_ENV: "production",
  // Fixture only: the shipped grown-up stories are not approved, so this local run uses a synthetic,
  // approved test bank (tests/fixtures). STORY_BANK=fixture is ignored outside pilot mode on localhost.
  STORY_BANK: "fixture",
  // Real-PDF proof: book 001 from the verified catalogue, kept in a private local store outside the repo.
  BOOK_DELIVERY: "on",
  BOOKS_STORAGE: "local",
  BOOKS_LOCAL_DIR: process.env.E2E_BOOK_STORE ?? "",
};
delete env.PILOT_CHECKOUT_CURRENCIES;

const BOOK_SHA = "67b863edf27be7b24e615682f52341a1046bbdd632e70c02031f083a8ae0f64e";
if (!env.BOOKS_LOCAL_DIR) throw new Error("Set E2E_BOOK_STORE to a private folder outside the repo.");
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const sql = postgres(DB, { max: 1 });
const outbox = () => (fs.existsSync(path.join(ROOT, ".outbox")) ? fs.readdirSync(path.join(ROOT, ".outbox")) : []);
const outboxFor = (email) => outbox().filter((f) => f.endsWith(`-${sanitise(email)}.html`) || (f.endsWith(".pdf") && f.includes(`-${sanitise(email)}-`)));
const pdfsFor = (email) => outboxFor(email).filter((f) => f.endsWith(".pdf"));
// With book delivery on, the routine arrives as an email with a signed book link (no generated PDF).
const routineMailsFor = (email) => outboxFor(email).filter((f) => f.endsWith(".html"))
  .filter((f) => fs.readFileSync(path.join(ROOT, ".outbox", f), "utf8").includes("| Subject: Tonight's Reading Routine"));
function loginTokenFor(email) {
  const files = outbox().filter((f) => f.endsWith(`-${sanitise(email)}.html`)).sort();
  for (const f of files.reverse()) {
    const body = fs.readFileSync(path.join(ROOT, ".outbox", f), "utf8");
    const m = body.match(/\/auth\/verify\?t=([A-Za-z0-9_-]+)/);
    if (m) return m[1];
  }
  return null;
}


/** The reading check, answered by one button for every word (the parent's real answers on the check screen). */
async function readingCheck(page, answer) {
  await page.click("text=Start the check");
  let clicks = 0;
  while (clicks < 80 && !(await page.textContent("body")).includes("Thank you for checking together")) {
    const btn = page.getByRole("button", { name: answer, exact: true });
    if ((await btn.count()) === 0) {
      await page.waitForTimeout(300);
      clicks++;
      continue;
    }
    await btn.click();
    clicks++;
    await page.waitForTimeout(120);
  }
  await page.waitForSelector("text=Thank you for checking together", { timeout: 30_000 });
  return (await page.textContent("body")).match(/Level (\d+)/)?.[1] ?? null;
}
/** Routine emails for one child, by the subject line the email carries. */
const routineFor = (email, childName) =>
  routineMailsFor(email).filter((f) => fs.readFileSync(path.join(ROOT, ".outbox", f), "utf8").includes(`| Subject: Tonight's Reading Routine for ${childName}`));
const mailBody = (f) => fs.readFileSync(path.join(ROOT, ".outbox", f), "utf8");
const bookLinkIn = (body, token) => {
  const m = body.match(new RegExp(`/b/${token}\\?e=\\d+&(?:amp;)?s=[A-Za-z0-9_-]+`));
  return m ? `${APP}${m[0].replace(/&amp;/g, "&")}` : null;
};

async function waitFor(fn, label, ms = 60_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if (await fn()) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`timed out waiting for ${label}`);
}

function run(cmd, args, options) {
  return execFileSync(cmd, args, { stdio: "inherit", env, ...options });
}

async function main() {
  // Catalogue proof before the app starts: the row and the stored bytes must both carry book 001's SHA-256.
  const bookRow = await sql`select sha256 from book_files where book_id = '001'`;
  const storedHash = fs.existsSync(path.join(env.BOOKS_LOCAL_DIR, "books", "001.pdf"))
    ? crypto.createHash("sha256").update(fs.readFileSync(path.join(env.BOOKS_LOCAL_DIR, "books", "001.pdf"))).digest("hex")
    : null;
  check("catalogue: book 001 row carries the verified SHA-256", bookRow[0]?.sha256 === BOOK_SHA);
  check("catalogue: the private stored PDF matches the verified SHA-256", storedHash === BOOK_SHA);
  if (bookRow[0]?.sha256 !== BOOK_SHA || storedHash !== BOOK_SHA) throw new Error("book 001 is not loaded from the verified catalogue");

  const mock = await startStripeMock({ port: MOCK_PORT, appUrl: APP, webhookSecret: env.STRIPE_WEBHOOK_SECRET, log: (m) => console.log(`  [mock] ${m}`) });
  console.log(`tag ${tag}: owner ${OWNER}, pending ${PENDING}, cancel ${CANCEL}`);

  // The build uses the same pilot environment as the run, so pilot pages are server-rendered.
  if (!process.env.E2E_SKIP_BUILD) run("npx", ["next", "build"]);
  // Start next directly in its own process group, so stopping it also stops its workers.
  const nextBin = require.resolve("next/dist/bin/next");
  const app = spawn(process.execPath, [nextBin, "start", "-p", String(APP_PORT)], { env, cwd: ROOT, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let appLog = "";
  app.stdout.on("data", (d) => (appLog += d));
  app.stderr.on("data", (d) => (appLog += d));
  app.on("exit", (code) => (appLog += `\n[app exited ${code}]\n`));

  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    await waitFor(async () => (await fetch(`${APP}/start`)).status === 200, "app");

    // Synthetic parents exist only for this run; reset nothing else.
    const pendingCtx = await browser.newContext();
    const ownerCtx = await browser.newContext();
    const cancelCtx = await browser.newContext();
    const pending = await pendingCtx.newPage();
    const owner = await ownerCtx.newPage();
    const cancel = await cancelCtx.newPage();

    // ---------- 1. /start is adult-only and shows the fixed prices ----------
    await pending.goto(`${APP}/start`);
    const startBody = await pending.textContent("body");
    check("start shows CA$10 a month and CA$100 a year", startBody.includes("CA$10 a month") && startBody.includes("CA$100 a year"));
    check("start shows 14 days free and the renewal and first-charge date", startBody.includes("14 days free") && startBody.includes("The first charge is on"));
    check("start has no child form, age, or reading check", !startBody.includes("First name or nickname") && !startBody.includes("A quick reading check") && (await pending.locator('input[type="time"], input[name="children"], input[type="number"]').count()) === 0);

    // ---------- 2. Pending: checkout started, never completed ----------
    await pending.fill("#email", PENDING);
    await pending.fill("#pname", "Pat");
    await pending.selectOption("#region", "ON");
    await pending.check('input[type="checkbox"]');
    await pending.click('button[type="submit"]');
    await pending.waitForURL(/\/checkout\/cs_/, { timeout: 30_000 });
    check("pending: checkout opens on the Stripe mock", pending.url().includes("/checkout/cs_"));

    await pending.goto(`${APP}/welcome`);
    const pendingWelcome = await pending.textContent("body");
    check("pending: welcome before confirmation asks for the sign-in link", pendingWelcome.includes("Check your email for the sign-in link"));
    check("pending: welcome shows no profile link", !pendingWelcome.includes("Create your child"));
    await pending.goto(`${APP}/pilot/profile`);
    check("pending: profile redirects to sign-in, no form rendered", pending.url().includes("/account/login") && !(await pending.textContent("body")).includes("First name or nickname"));
    await pending.goto(`${APP}/pilot/check`);
    check("pending: reading check redirects to sign-in, not rendered", pending.url().includes("/account/login") && !(await pending.textContent("body")).includes("A quick reading check"));
    const pendingOutbox = await pending.request.get(`${APP}/pilot/outbox`, { maxRedirects: 0 });
    check("pending: owner preview is not found when signed out", pendingOutbox.status() === 404, `status ${pendingOutbox.status()}`);
    const pr = await pending.request.post(`${APP}/api/pilot/profile`, { data: { firstName: "Sam", interests: [] } });
    check("pending: profile API refuses without a confirmed trial", pr.status() === 403, `status ${pr.status()}`);
    check("pending: no welcome email was sent for an unconfirmed trial", outboxFor(PENDING).length === 0);

    // ---------- 3. Matching owner: confirmed trial, sign in, profile, check, routine ----------
    await owner.goto(`${APP}/start`);
    await owner.fill("#email", OWNER);
    await owner.fill("#pname", "Owner");
    await owner.selectOption("#region", "ON");
    await owner.check('input[type="checkbox"]');
    await owner.click('button[type="submit"]');
    await owner.waitForURL(/\/checkout\/cs_/, { timeout: 30_000 });
    await owner.click("#start-trial");
    await owner.waitForURL(/\/welcome\?session_id=cs_/, { timeout: 60_000 });
    const ownerWelcome = await owner.textContent("body");
    check("owner: the session_id return page does not grant access by itself", owner.url().includes("session_id=") && ownerWelcome.includes("Check your email for the sign-in link") && !ownerWelcome.includes("Create your child"));
    await owner.goto(`${APP}/pilot/profile`);
    check("owner: profile is not rendered before sign-in", owner.url().includes("/account/login") && !(await owner.textContent("body")).includes("First name or nickname"));

    await waitFor(() => loginTokenFor(OWNER), "owner welcome email");
    await owner.goto(`${APP}/auth/verify?t=${loginTokenFor(OWNER)}`);
    await owner.click("button[type=submit]");
    await owner.waitForURL(/\/account/, { timeout: 30_000 });
    await owner.goto(`${APP}/welcome`);
    check("owner: confirmed and signed in, welcome offers the profile", (await owner.textContent("body")).includes("Your trial is confirmed") && (await owner.locator('a[href="/pilot/profile"]').count()) === 1);

    await owner.goto(`${APP}/pilot/profile`);
    const profileBody = await owner.textContent("body");
    check("owner: profile asks only for first name or nickname and interests", profileBody.includes("First name or nickname") && (await owner.locator('input[type="number"], input[type="date"], textarea').count()) === 0);
    // "Pets" can be a curated interest label, so this checks the form fields, not the words.
    const names = await owner.$$eval("input, textarea, select", (els) => els.map((e) => e.getAttribute("name") ?? e.id));
    const banned = names.filter((n) => /age|pronoun|special|pet|favourite|people|children|level/i.test(n) && n !== "pname");
    check("owner: profile has no age, pronouns, favourite-things, people or pets fields", banned.length === 0 && (await owner.locator("textarea").count()) === 0, banned.join(",") || "");
    await owner.fill("#name", "Sam");
    await owner.check('input[type="checkbox"] >> nth=0');
    await owner.click('button[type="submit"]');
    await owner.waitForURL(/\/pilot\/check/, { timeout: 30_000 });
    check("owner: after the profile, the reading check opens", (await owner.textContent("body")).includes("A quick reading check"));

    // Before the check is applied: no level, no send, no routine PDF.
    await owner.goto(`${APP}/account`);
    const beforeAccount = await owner.textContent("body");
    check("owner: account hides the child until the check is finished", beforeAccount.includes("Nothing is sent until Sam") && !beforeAccount.includes("Send today") && !/Level \d/.test(beforeAccount));
    await sql`update parents set delivery_time = '00:00', timezone = 'UTC' where email = ${OWNER}`;
    const dispatch1 = await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    check("owner: nightly run before placement sends nothing to the owner", dispatch1.status === 200 && routineMailsFor(OWNER).length === 0, `status ${dispatch1.status}, routines ${routineMailsFor(OWNER).length}`);

    await owner.goto(`${APP}/pilot/check`);
    await owner.click("text=Start the check");
    let clicks = 0;
    while (clicks < 60 && !(await owner.textContent("body")).includes("Thank you for checking together")) {
      const notYet = owner.getByRole("button", { name: "Not yet" });
      if ((await notYet.count()) === 0) {
        await owner.waitForTimeout(400);
        clicks++;
        continue;
      }
      await notYet.click();
      clicks++;
      await owner.waitForTimeout(150);
    }
    await owner.waitForSelector("text=Thank you for checking together", { timeout: 30_000 });
    const doneText = await owner.textContent("body");
    const levelMatch = doneText.match(/Level (\d+)/);
    check("owner: the check is applied and shows a starting level", Boolean(levelMatch), levelMatch ? `Level ${levelMatch[1]}` : "no level");

    await owner.goto(`${APP}/account`);
    const afterAccount = await owner.textContent("body");
    check("owner: account now shows the level and the send button", /Level \d/.test(afterAccount) && afterAccount.includes("Send today"));
    // The parent chooses the printed book's starting point. Book 001 is the first nightly book.
    await owner.goto(`${APP}/account`);
    await owner.click("text=Edit interests, people and pets");
    await owner.click("text=Printed book: starting point and pause");
    // Wait for the server action's response, so the reload reads the saved placement.
    await Promise.all([
      owner.waitForResponse((r) => r.request().method() === "POST" && r.url().startsWith(`${APP}/account`)),
      owner.click('button[value="start"]'),
    ]);
    await owner.goto(`${APP}/account`);
    check("owner: starting point saved from the verified library", (await owner.textContent("body")).includes("Starting from the beginning"));
    await sql`update parents set delivery_time = '00:00', timezone = 'UTC' where email = ${OWNER}`;
    const dispatch2 = await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    check("owner: after placement, tonight's routine email is sent once, with a book link", dispatch2.status === 200 && routineMailsFor(OWNER).length === 1 && pdfsFor(OWNER).length === 0, `status ${dispatch2.status}, routines ${routineMailsFor(OWNER).length}, pdfs ${pdfsFor(OWNER).length}`);
    const dispatch3 = await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    check("owner: a second run the same day does not duplicate it", dispatch3.status === 200 && routineMailsFor(OWNER).length === 1, `status ${dispatch3.status}, routines ${routineMailsFor(OWNER).length}`);

    // Owner-only preview of the synthetic outbox: the routine email, served privately.
    const routineFile = routineMailsFor(OWNER)[0];
    await owner.goto(`${APP}/pilot/outbox`);
    const previewHtml = await owner.content();
    check("owner preview: page lists the owner's own routine email and is noindex", Boolean(routineFile) && previewHtml.includes(encodeURIComponent(routineFile)) && /name="robots" content="[^"]*noindex/.test(previewHtml));
    const mail = await owner.request.get(`${APP}/api/pilot/outbox/${encodeURIComponent(routineFile ?? "none")}`);
    check("owner preview: email served privately, noindex, no-store", mail.status() === 200 && mail.headers()["content-type"]?.includes("text/html") && mail.headers()["x-robots-tag"]?.includes("noindex") && mail.headers()["cache-control"]?.includes("no-store"), `status ${mail.status()}`);

    // ---------- 3b. Real PDF: the emailed link, authorised download, negative access ----------
    const routineMail = outboxFor(OWNER).filter((f) => f.endsWith(".html")).sort().reverse()
      .map((f) => fs.readFileSync(path.join(ROOT, ".outbox", f), "utf8"))
      .find((b) => /\/b\/[A-Za-z0-9_-]+\?e=\d+/.test(b));
    const linkMatch = routineMail?.match(/\/b\/[A-Za-z0-9_-]+\?e=\d+&(?:amp;)?s=[A-Za-z0-9_-]+/);
    check("book: the routine email carries a signed book link", Boolean(linkMatch));
    const bookLink = linkMatch ? `${APP}${linkMatch[0].replace(/&amp;/g, "&")}` : null;
    const routineToken = bookLink?.match(/\/b\/([A-Za-z0-9_-]+)/)?.[1];
    if (!bookLink) throw new Error("no book link to test");

    const anon = await fetch(bookLink, { redirect: "manual" });
    check("book: an anonymous request with the emailed link is refused", anon.status === 403, `status ${anon.status}`);

    const signed = await owner.request.get(bookLink, { maxRedirects: 0 });
    const location = signed.headers()["location"] ?? "";
    check("book: the signed-in owner is redirected to a short-lived private file link", signed.status() === 302 && location.includes("/api/pilot/books-local/books/001.pdf?e="), `status ${signed.status()}`);
    check("book: the redirect is private and not indexed", (signed.headers()["cache-control"] ?? "").includes("no-store") && (signed.headers()["x-robots-tag"] ?? "").includes("noindex"));
    const file = await owner.request.get(location);
    const fileBytes = await file.body();
    const fileHash = crypto.createHash("sha256").update(fileBytes).digest("hex");
    check("book: the downloaded PDF matches the verified SHA-256 exactly", file.status() === 200 && fileHash === BOOK_SHA && file.headers()["content-type"] === "application/pdf", `hash ${fileHash.slice(0, 12)}…`);

    const forged = await owner.request.get(bookLink.replace(/s=[^&]+/, "s=AAAA"), { maxRedirects: 0 });
    check("book: a forged signature is refused", forged.status() === 403, `status ${forged.status()}`);
    const expiredSig = crypto.createHmac("sha256", env.SESSION_SECRET).update(`book|${routineToken}|001|${Math.floor(Date.now() / 1000) - 60}`).digest("base64url");
    const expired = await owner.request.get(`${APP}/b/${routineToken}?e=${Math.floor(Date.now() / 1000) - 60}&s=${expiredSig}`, { maxRedirects: 0 });
    check("book: an expired link is refused (410)", expired.status() === 410, `status ${expired.status()}`);
    const localPath = new URL(location).pathname;
    const localExp = Number(new URL(location).searchParams.get("e"));
    const tampered = await fetch(`${APP}${localPath}?e=${localExp + 1}&s=${new URL(location).searchParams.get("s")}`);
    check("book: the private file link refuses a changed expiry", tampered.status === 403, `status ${tampered.status}`);
    const oldLocal = crypto.createHmac("sha256", env.SESSION_SECRET).update(`local|books/001.pdf|${Math.floor(Date.now() / 1000) - 60}`).digest("base64url");
    const oldFile = await fetch(`${APP}/api/pilot/books-local/books/001.pdf?e=${Math.floor(Date.now() / 1000) - 60}&s=${oldLocal}`);
    check("book: an expired private file link is refused (410)", oldFile.status === 410, `status ${oldFile.status}`);

    // ---------- 3c. Siblings: a second child through the real profile and check screens ----------
    await owner.goto(`${APP}/account`);
    await owner.click("text=Add another child");
    await owner.waitForURL(/\/pilot\/profile\?new=1/, { timeout: 30_000 });
    await owner.fill("#name", "Tam");
    await owner.check('input[type="checkbox"] >> nth=1');
    await owner.click('button[type="submit"]');
    await owner.waitForURL(/\/pilot\/check\?child=/, { timeout: 30_000 });
    const [{ id: tamId }] = await sql`select c.id from children c join parents p on p.id = c.parent_id where p.email = ${OWNER} and c.first_name = 'Tam'`;
    check("sibling: Tam's check opens from Tam's own link", owner.url().includes(`child=${tamId}`));
    const [{ level: samLevel }] = await sql`select c.level from children c join parents p on p.id = c.parent_id where p.email = ${OWNER} and c.first_name = 'Sam'`;
    const tamLevel = await readingCheck(owner, "Got it");
    check("sibling: Tam's check is applied", Boolean(tamLevel), tamLevel ? `Level ${tamLevel}` : "no level");
    check("siblings: Sam's and Tam's checks give different levels", String(samLevel) !== tamLevel, `Sam ${samLevel}, Tam ${tamLevel}`);

    await owner.goto(`${APP}/account`);
    // The innermost card that holds Tam's form (outer wrappers also match, and come first).
    const tamSec = owner.locator("section.card").filter({ has: owner.locator(`#lesson-${tamId}`) }).last();
    await tamSec.locator("summary", { hasText: "Edit interests, people and pets" }).click();
    await tamSec.locator("summary", { hasText: "Printed book" }).click();
    await tamSec.locator(`#lesson-${tamId}`).fill("3");
    await Promise.all([
      owner.waitForResponse((r) => r.request().method() === "POST" && r.url().startsWith(`${APP}/account`)),
      tamSec.locator('button[value="lesson"]').click(),
    ]);
    await tamSec.locator("summary", { hasText: "Grown-up read-aloud" }).click();
    await tamSec.locator(`#interest-${tamId}`).selectOption("animals");
    await tamSec.locator(`#nick-${tamId}`).fill("Tam");
    await tamSec.locator('input[name="personal"]').check();
    await Promise.all([
      owner.waitForResponse((r) => r.request().method() === "POST" && r.url().startsWith(`${APP}/account`)),
      tamSec.locator('button:has-text("Save story settings")').click(),
    ]);
    await sql`update parents set delivery_time = '00:00', timezone = 'UTC' where email = ${OWNER}`;
    const dispatch4 = await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    const dispatch5 = await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    check("siblings: each child gets their own routine email, once, and a second run adds none", dispatch4.status === 200 && dispatch5.status === 200 && routineFor(OWNER, "Sam").length === 1 && routineFor(OWNER, "Tam").length === 1, `Sam ${routineFor(OWNER, "Sam").length}, Tam ${routineFor(OWNER, "Tam").length}`);
    const [samToday] = await sql`select r.book_id, r.story->>'storyId' as story, r.token from routines r join children c on c.id = r.child_id join parents p on p.id = c.parent_id where p.email = ${OWNER} and c.first_name = 'Sam' order by r.for_date desc limit 1`;
    const [tamToday] = await sql`select r.book_id, r.story->>'storyId' as story, r.token from routines r join children c on c.id = r.child_id join parents p on p.id = c.parent_id where p.email = ${OWNER} and c.first_name = 'Tam' order by r.for_date desc limit 1`;
    check("siblings: different books tonight (Sam from the start, Tam from lesson 3)", samToday.book_id === "001" && tamToday.book_id && tamToday.book_id !== "001", `Sam ${samToday.book_id}, Tam ${tamToday.book_id}`);
    check("siblings: stories are chosen for each child (Tam's interest story, Sam's general)", /^synthetic-animals-/.test(tamToday.story) && /^synthetic-general-/.test(samToday.story), `Sam ${samToday.story}, Tam ${tamToday.story}`);
    check("siblings: each email names only its own child", mailBody(routineFor(OWNER, "Tam")[0]).includes("Tam") && !mailBody(routineFor(OWNER, "Tam")[0]).includes("for Sam"));

    // ---------- 3d. A second ACTIVE family: its own book downloads; the first family's link does not ----------
    const SECOND = `second-${tag}@example.invalid`;
    const secondCtx = await browser.newContext();
    const second = await secondCtx.newPage();
    await second.goto(`${APP}/start`);
    await second.fill("#email", SECOND);
    await second.fill("#pname", "Second");
    await second.selectOption("#region", "ON");
    await second.check('input[type="checkbox"]');
    await second.click('button[type="submit"]');
    await second.waitForURL(/\/checkout\/cs_/, { timeout: 30_000 });
    await second.click("#start-trial");
    await second.waitForURL(/\/welcome\?session_id=cs_/, { timeout: 60_000 });
    await waitFor(() => loginTokenFor(SECOND), "second family welcome email");
    await second.goto(`${APP}/auth/verify?t=${loginTokenFor(SECOND)}`);
    await second.click("button[type=submit]");
    await second.waitForURL(/\/account/, { timeout: 30_000 });
    await second.goto(`${APP}/pilot/profile`);
    await second.fill("#name", "Eve");
    await second.check('input[type="checkbox"] >> nth=0');
    await second.click('button[type="submit"]');
    await second.waitForURL(/\/pilot\/check/, { timeout: 30_000 });
    const eveLevel = await readingCheck(second, "Not yet");
    check("second family: its own reading check is applied", Boolean(eveLevel));
    await second.goto(`${APP}/account`);
    await second.click("text=Edit interests, people and pets");
    await second.click("text=Printed book: starting point and pause");
    await Promise.all([
      second.waitForResponse((r) => r.request().method() === "POST" && r.url().startsWith(`${APP}/account`)),
      second.click('button[value="start"]'),
    ]);
    await sql`update parents set delivery_time = '00:00', timezone = 'UTC' where email = ${SECOND}`;
    const dispatch6 = await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    check("second family: its routine is sent with a book link", dispatch6.status === 200 && routineFor(SECOND, "Eve").length === 1);
    const [eveRoutine] = await sql`select r.token, r.book_id from routines r join children c on c.id = r.child_id join parents p on p.id = c.parent_id where p.email = ${SECOND}`;
    const eveLink = bookLinkIn(mailBody(routineFor(SECOND, "Eve")[0]), eveRoutine.token);
    check("second family: the email carries Eve's own signed link to book 001", Boolean(eveLink) && eveRoutine.book_id === "001");
    const [samRoutine] = await sql`select r.token from routines r join children c on c.id = r.child_id join parents p on p.id = c.parent_id where p.email = ${OWNER} and c.first_name = 'Sam' order by r.for_date desc limit 1`;
    const samLink = bookLinkIn(mailBody(routineFor(OWNER, "Sam")[0]), samRoutine.token);
    const eveOwn = await second.request.get(eveLink, { maxRedirects: 0 });
    check("second family: its own link redirects to its private file", eveOwn.status() === 302, `status ${eveOwn.status()}`);
    const eveFile = await second.request.get(eveOwn.headers()["location"]);
    const eveSha = crypto.createHash("sha256").update(await eveFile.body()).digest("hex");
    check("second family: its own PDF matches the verified SHA-256", eveFile.status() === 200 && eveSha === BOOK_SHA, `hash ${eveSha.slice(0, 12)}…`);
    const eveOnFirst = await second.request.get(samLink, { maxRedirects: 0 });
    check("second family: the first family's book link is refused", eveOnFirst.status() === 403, `status ${eveOnFirst.status()}`);
    const ownerOnSecond = await owner.request.get(eveLink, { maxRedirects: 0 });
    check("first family: the second family's book link is refused", ownerOnSecond.status() === 403, `status ${ownerOnSecond.status()}`);
    await secondCtx.close();

    // ---------- 3e. Returning owner: sign out and back in; both children and prior routines are unchanged ----------
    const snapshot = () => sql`select c.first_name, c.level, c.book_cursor, c.placement_mode, (select count(*) from routines r where r.child_id = c.id)::int as routines from children c join parents p on p.id = c.parent_id where p.email = ${OWNER} order by c.first_name`;
    const beforeReturn = await snapshot();
    await owner.goto(`${APP}/account`);
    await owner.click("text=Sign out");
    const mailsBeforeLogin = outboxFor(OWNER).length;
    await owner.goto(`${APP}/account/login`);
    await owner.fill("#email", OWNER);
    await owner.click("text=Email me a sign-in link");
    await waitFor(async () => outboxFor(OWNER).length > mailsBeforeLogin, "owner's sign-in email");
    await owner.goto(`${APP}/auth/verify?t=${loginTokenFor(OWNER)}`);
    await owner.click("button[type=submit]");
    await owner.waitForURL(/\/account/, { timeout: 30_000 });
    const afterReturn = await owner.textContent("body");
    check("returning owner: both children and their routines are still there", JSON.stringify(await snapshot()) === JSON.stringify(beforeReturn) && afterReturn.includes("Sam") && afterReturn.includes("Tam"), JSON.stringify(beforeReturn.map((r) => [r.first_name, r.routines])));

    // Same owner, later revoked: the owner's own signed-in session and emailed link must stop working once the
    // subscription is cancelled. Entitlement is checked on every request, not only at sign-in.
    const [ownerRow] = await sql`select stripe_subscription_id from parents where email = ${OWNER}`;
    const revokeRes = await fetch(`${MOCK}/__cancel/${ownerRow.stripe_subscription_id}`, { method: "POST" });
    check("revoked owner: the Stripe mock cancels the owner's subscription", revokeRes.status === 200);
    await waitFor(async () => {
      const [r] = await sql`select subscription_status from parents where email = ${OWNER}`;
      return r.subscription_status === "canceled";
    }, "owner's cancellation to apply", 30_000);
    const revokedLink = await owner.request.get(bookLink, { maxRedirects: 0 });
    check("revoked owner: the emailed book link is refused after cancellation", revokedLink.status() === 403, `status ${revokedLink.status()}`);

    // ---------- 4. Cancelled family: confirmed, then cancelled ----------
    await cancel.goto(`${APP}/start`);
    await cancel.fill("#email", CANCEL);
    await cancel.selectOption("#region", "ON");
    await cancel.check('input[type="checkbox"]');
    await cancel.click('button[type="submit"]');
    await cancel.waitForURL(/\/checkout\/cs_/, { timeout: 30_000 });
    await cancel.click("#start-trial");
    await cancel.waitForURL(/\/welcome\?session_id=cs_/, { timeout: 60_000 });
    await waitFor(() => loginTokenFor(CANCEL), "cancel welcome email");
    await cancel.goto(`${APP}/auth/verify?t=${loginTokenFor(CANCEL)}`);
    await cancel.click("button[type=submit]");
    await cancel.waitForURL(/\/account/, { timeout: 30_000 });
    await cancel.goto(`${APP}/welcome`);
    check("cancelled: confirmed before cancelling", (await cancel.textContent("body")).includes("Your trial is confirmed"));

    const state = await (await fetch(`${MOCK}/__state`)).json();
    const completed = state.sessions.filter((s) => s.status === "complete");
    const cancelSub = completed[completed.length - 1].subscription;
    const cancelRes = await fetch(`${MOCK}/__cancel/${cancelSub}`, { method: "POST" });
    check("cancelled: the Stripe mock cancels the subscription and sends the signed event", cancelRes.status === 200);
    await waitFor(async () => (await (await fetch(`${APP}/welcome`, { headers: { cookie: await cookieFor(cancelCtx) } })).text()).includes("Confirming your trial"), "cancellation to apply", 30_000);

    await cancel.goto(`${APP}/welcome`);
    check("cancelled: welcome no longer offers the profile", !(await cancel.textContent("body")).includes("Create your child"));
    await cancel.goto(`${APP}/pilot/profile`);
    check("cancelled: profile sends back to the pending page, no form", cancel.url().endsWith("/welcome") && !(await cancel.textContent("body")).includes("First name or nickname"));
    await cancel.goto(`${APP}/pilot/check`);
    check("cancelled: reading check sends back to the pending page, not rendered", cancel.url().endsWith("/welcome") && !(await cancel.textContent("body")).includes("A quick reading check"));
    const cancelProfileApi = await cancel.request.post(`${APP}/api/pilot/profile`, { data: { firstName: "Kim", interests: [] } });
    check("cancelled: profile API refuses", cancelProfileApi.status() === 403, `status ${cancelProfileApi.status()}`);
    const cancelPreview = await cancel.request.get(`${APP}/pilot/outbox`, { maxRedirects: 0 });
    check("cancelled: owner preview refused (not the owner)", cancelPreview.status() === 404);
    const cancelBook = await cancel.request.get(bookLink, { maxRedirects: 0 });
    check("book: another family's signed-in session cannot open the owner's book", cancelBook.status() === 403, `status ${cancelBook.status()}`);

    const cancelFile = await cancel.request.get(`${APP}/api/pilot/outbox/${encodeURIComponent(routineFile)}`);
    check("cancelled: owner's routine email is not readable by another family", cancelFile.status() === 404, `status ${cancelFile.status()}`);

    // Books and sends withheld by dispatch for the cancelled family.
    await sql`update parents set delivery_time = '00:00', timezone = 'UTC' where email = ${CANCEL}`;
    await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    check("cancelled: nothing is sent to the cancelled family", pdfsFor(CANCEL).length === 0);
  } finally {
    await browser.close();
    try {
      process.kill(-app.pid, "SIGTERM");
    } catch {
      /* already gone */
    }
    fs.writeFileSync(path.join(process.env.E2E_LOG_DIR ?? ROOT, "pilot-app.log"), appLog);
    await mock.close();
    await sql.end();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.log("FAILED:", failed.map((f) => f.name));
    process.exitCode = 1;
  }
}

async function cookieFor(ctx) {
  const cookies = await ctx.cookies(APP);
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

main().catch((e) => {
  console.error("browser run failed:", e);
  process.exitCode = 1;
});
