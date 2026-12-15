// End-to-end checks for the onboarding reading check. Run against a dev server:
//   SITE_STAGING=0 npx next dev -p 3300 &   then   BASE_URL=http://localhost:3300 node tests/e2e/placement-check.e2e.cjs
// It never submits signup, so nothing is created, charged or sent.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Playwright is provided globally in this environment.
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3300";
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok, detail });

async function reachCheck(page) {
  await page.goto(`${BASE}/start`, { waitUntil: "networkidle", timeout: 180000 });
  await page.fill("#email", "parent@example.com");
  await page.getByRole("button", { name: "Next: about your child" }).click();
  await page.fill("#cname", "Sam");
  await page.fill("#cage", "6");
  await page.fill("#fav", "dinosaurs");
  await page.getByRole("button", { name: "Next: reading check" }).click();
  await page.getByRole("button", { name: "Start the check" }).click();
}

const tap = (page, label) => page.getByRole("button", { name: label, exact: true }).click();

async function run(label, width, mobile) {
  const browser = globalThis.__browser;
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  const page = await ctx.newPage();
  const writes = [];
  page.on("request", (r) => {
    if (r.method() !== "GET" && !r.url().includes("/_next/")) writes.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  await reachCheck(page);

  // 1. Blank / abandoned: stop for today sends nothing and offers no next step.
  await tap(page, "Got it");
  await tap(page, "Stop for today");
  const noNext = (await page.getByRole("button", { name: "Next: delivery time" }).count()) === 0;
  check(`${label}: abandoned check cannot place`, noNext && (await page.getByText("Nothing has been saved").count()) === 1);

  // 2. Early stop never advances: two misses at Level 1 suggest Level 1.
  await reachCheck(page);
  await tap(page, "Not yet");
  await tap(page, "Not yet");
  await page.getByText("Thank you for checking together").waitFor({ timeout: 30000 });
  const lvl1 = (await page.locator("p").filter({ hasText: "could start at" }).first().textContent()) ?? "";
  check(`${label}: early stop never advances (Level 1)`, lvl1.includes("Level 1"), lvl1.trim());

  // 3. A correct check suggests the relevant prior skill: read Levels 1 and 6 well, miss two on 12.
  await reachCheck(page);
  for (let cp = 0; cp < 2; cp++) for (let i = 0; i < 5; i++) await tap(page, "Got it");
  await tap(page, "Not yet");
  await tap(page, "Not yet");
  await page.getByText("Thank you for checking together").waitFor({ timeout: 30000 });
  const lvl6 = (await page.locator("p").filter({ hasText: "could start at" }).first().textContent()) ?? "";
  check(`${label}: correct check suggests a prior level (Level 6, not 12)`, lvl6.includes("Level 6"), lvl6.trim());
  const reason = (await page.locator("p").filter({ hasText: "Two words were not yet secure" }).count()) === 1;
  check(`${label}: the reason is shown to the parent`, reason);

  // 4. Age and grade cannot bypass: the only route forward is a finished check.
  check(`${label}: no write request other than the check`, writes.every((w) => w.includes("/api/placement/verify")), writes.join(", ") || "none");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(`${label}: no horizontal overflow`, overflow === 0, `${overflow}px`);
  await ctx.close();
}

(async () => {
  globalThis.__browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox"] });
  await run("mobile", 390, true);
  await run("desktop", 1280, false);
  await globalThis.__browser.close();
  let failed = 0;
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  [${r.detail}]` : ""}`);
    if (!r.ok) failed++;
  }
  process.exit(failed ? 1 : 0);
})();
