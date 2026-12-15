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
  // Fixture only: the shipped grown-up stories are not yet reviewed, so the synthetic run uses
  // draft stories. This flag must never be set for a real pilot parent.
  ALLOW_DRAFT_STORIES: "1",
};
delete env.PILOT_CHECKOUT_CURRENCIES;

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const sql = postgres(DB, { max: 1 });
const outbox = () => (fs.existsSync(path.join(ROOT, ".outbox")) ? fs.readdirSync(path.join(ROOT, ".outbox")) : []);
const outboxFor = (email) => outbox().filter((f) => f.endsWith(`-${sanitise(email)}.html`) || (f.endsWith(".pdf") && f.includes(`-${sanitise(email)}-`)));
const pdfsFor = (email) => outboxFor(email).filter((f) => f.endsWith(".pdf"));
function loginTokenFor(email) {
  const files = outbox().filter((f) => f.endsWith(`-${sanitise(email)}.html`)).sort();
  for (const f of files.reverse()) {
    const body = fs.readFileSync(path.join(ROOT, ".outbox", f), "utf8");
    const m = body.match(/\/auth\/verify\?t=([A-Za-z0-9_-]+)/);
    if (m) return m[1];
  }
  return null;
}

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
    check("owner: nightly run before placement sends nothing to the owner", dispatch1.status === 200 && pdfsFor(OWNER).length === 0, `status ${dispatch1.status}, pdfs ${pdfsFor(OWNER).length}`);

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
    await sql`update parents set delivery_time = '00:00', timezone = 'UTC' where email = ${OWNER}`;
    const dispatch2 = await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    check("owner: after placement, tonight's routine is sent once (one PDF)", dispatch2.status === 200 && pdfsFor(OWNER).length === 1, `status ${dispatch2.status}, pdfs ${pdfsFor(OWNER).length}`);
    const dispatch3 = await fetch(`${APP}/api/cron/dispatch`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
    check("owner: a second run the same day does not duplicate it", dispatch3.status === 200 && pdfsFor(OWNER).length === 1);

    // Owner-only preview of the synthetic outbox.
    await owner.goto(`${APP}/pilot/outbox`);
    const previewHtml = await owner.content();
    check("owner preview: page lists the owner's own PDF and is noindex", previewHtml.includes("Routine PDF") && /name="robots" content="[^"]*noindex/.test(previewHtml));
    const pdfName = pdfsFor(OWNER)[0];
    const pdf = await owner.request.get(`${APP}/api/pilot/outbox/${encodeURIComponent(pdfName)}`);
    const pdfBytes = await pdf.body();
    check("owner preview: PDF served privately, noindex, starts %PDF", pdf.status() === 200 && pdf.headers()["content-type"] === "application/pdf" && pdf.headers()["x-robots-tag"]?.includes("noindex") && pdf.headers()["cache-control"]?.includes("no-store") && pdfBytes.subarray(0, 4).toString() === "%PDF", `status ${pdf.status()}`);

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
    const cancelFile = await cancel.request.get(`${APP}/api/pilot/outbox/${encodeURIComponent(pdfName)}`);
    check("cancelled: owner's PDF is not readable by another family", cancelFile.status() === 404, `status ${cancelFile.status()}`);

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
