// End-to-end checks for the staging-only "Test one night" walkthrough.
//   npx next dev -p 3400                          (staging is the default)
//   BASE_URL=http://localhost:3400 node tests/e2e/test-one-night.e2e.cjs
// Optional 404 check (non-staging server on another port):
//   SITE_STAGING=0 npx next dev -p 3401
//   BASE_URL=http://localhost:3400 OFF_URL=http://localhost:3401 node tests/e2e/test-one-night.e2e.cjs
// It makes no writes, sends no email and uses no account.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Playwright is provided globally in this environment.
const { chromium, devices } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3400";
const OFF = process.env.OFF_URL ?? "";
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail });

async function completeCheck(page) {
  // Tap "Got it" on the one enabled word, until the check reports a finished result.
  for (let i = 0; i < 60; i++) {
    const done = await page.locator("h1#result-title").count();
    if (done > 0) return;
    const next = page.locator("button[aria-label$=': got it']:not([disabled])").first();
    await next.click();
  }
  throw new Error("check did not finish");
}

async function startCheck(page) {
  await page.getByRole("button", { name: "Start the check" }).click();
}

async function run(browser, label, contextOptions) {
  const ctx = await browser.newContext(contextOptions);
  const page = await ctx.newPage();
  const writes = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname !== "localhost" && u.hostname !== "127.0.0.1") writes.push(`EXTERNAL ${r.method()} ${u.host}`);
    else if (r.method() !== "GET" && !u.pathname.startsWith("/_next/")) writes.push(`${r.method()} ${u.pathname}`);
  });

  await page.goto(`${BASE}/test-one-night`, { waitUntil: "networkidle", timeout: 180000 });
  const robots = await page.locator('meta[name="robots"]').getAttribute("content");
  check(`${label}: noindex meta`, /noindex/.test(robots ?? ""), robots ?? "none");
  check(`${label}: staging note shown`, await page.getByText("Private preview for review only").first().isVisible());
  check(`${label}: no horizontal overflow`, (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);

  // Incomplete: start, answer one word, stop. No starting point, no example.
  await startCheck(page);
  await page.locator("button[aria-label$=': got it']:not([disabled])").first().click();
  await page.getByRole("button", { name: "Stop for today", exact: true }).click();
  check(`${label}: incomplete check says nothing was saved`, await page.getByText("Nothing was saved").first().isVisible());
  check(`${label}: incomplete check gives no starting point`, await page.getByText("No starting point yet").first().isVisible());
  check(`${label}: incomplete check hides the example`, (await page.getByText("Tonight's reader (fixed example)").count()) === 0);

  // Reset from the incomplete state, then complete a full check.
  await page.getByRole("button", { name: "Start over (clears this walkthrough)" }).click();
  await startCheck(page);
  await completeCheck(page);
  const starting = await page.getByText("pretend starting point is").first().textContent();
  check(`${label}: completed check shows a starting point`, /Level \d+/.test(starting ?? ""), starting ?? "");
  check(`${label}: example is labelled as fixed`, await page.getByText("locked to Level 4 for everyone").first().isVisible());
  const coachingOk = await page.getByText("Point at the spelling, say each sound, blend the sounds together").first().isVisible();
  check(`${label}: exact phonics coaching cue shown`, coachingOk);
  const vocabItems = await page.locator("ul li strong").allTextContents();
  check(`${label}: exactly two vocabulary words in the story`, vocabItems.length === 2, vocabItems.join(", "));
  check(`${label}: talk prompt shown`, await page.getByText("Ask together:").first().isVisible());
  const emailText = await page.locator("pre").first().textContent();
  check(`${label}: sample email shows one two-word list`, /Two words for tonight/.test(emailText) && !/Spark Words:/.test(emailText));
  check(`${label}: sample email is labelled static`, await page.getByText("static, not sent").first().isVisible());

  // Keyboard: the start button and got/not-yet buttons work with Enter and Space.
  await page.getByRole("button", { name: "Start over (clears this walkthrough)" }).focus();
  await page.keyboard.press("Tab");
  check(`${label}: keyboard can reach the next control`, await page.evaluate(() => document.activeElement?.tagName === "BUTTON"));
  await page.getByRole("button", { name: "Start over (clears this walkthrough)" }).click();
  await page.getByRole("button", { name: "Start the check" }).focus();
  await page.keyboard.press("Enter");
  const firstGot = page.locator("button[aria-label$=': got it']:not([disabled])").first();
  await firstGot.focus();
  await page.keyboard.press("Space");
  check(`${label}: Space marks a word with the keyboard`, (await page.locator("button[aria-pressed='true']").count()) >= 1);

  // Back navigation clears in-memory state: a finished check does not survive leaving the page.
  await page.getByRole("button", { name: "Start over (clears this walkthrough)" }).click();
  await startCheck(page);
  await completeCheck(page);
  await page.goto(`${BASE}/research`, { waitUntil: "networkidle" });
  await page.goBack({ waitUntil: "networkidle" });
  check(`${label}: back navigation starts fresh`, await page.getByText("No starting point yet").first().isVisible());

  // No storage, no cookies, no writes, no external hosts.
  const cookies = await ctx.cookies();
  check(`${label}: no cookies set`, cookies.length === 0, `${cookies.length} cookie(s)`);
  const storage = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }));
  check(`${label}: no browser storage used`, storage.local === 0 && storage.session === 0, JSON.stringify(storage));
  check(`${label}: no network writes or external requests`, writes.length === 0, writes.join("; "));

  await ctx.close();
}

async function notFoundOff(browser) {
  if (!OFF) return;
  const page = await (await browser.newContext()).newPage();
  const res = await page.goto(`${OFF}/test-one-night`, { waitUntil: "domcontentloaded" });
  check("non-staging: /test-one-night returns 404", res.status() === 404, `status ${res.status()}`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
  // iPhone emulation by name: do not set deviceScaleFactor (Playwright sets the real one).
  await run(browser, "iPhone", { ...devices["iPhone 13"] });
  await run(browser, "desktop", { viewport: { width: 1280, height: 900 } });
  await notFoundOff(browser);
  await browser.close();

  let failed = 0;
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  [${r.detail}]` : ""}`);
    if (!r.ok) failed++;
  }
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
