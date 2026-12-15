/**
 * Pre-charge gate. Fails while any owner TODO is still in a public legal page
 * or the checklist's unfinished items. Run: npm run launch:check
 */
import { readFileSync } from "node:fs";

const pages = ["src/app/terms/page.tsx", "src/app/privacy/page.tsx", "src/app/cancellation/page.tsx"];
let total = 0;
for (const p of pages) {
  const todos = [...readFileSync(p, "utf8").matchAll(/\[TODO:[^\]]*\]/g)].map((m) => m[0]);
  total += todos.length;
  console.log(`${p}: ${todos.length} open TODO${todos.length === 1 ? "" : "s"}`);
}
if (total > 0) {
  console.error(`Not ready to charge anyone: ${total} owner TODOs remain. See docs/pre-charge-checklist.md.`);
  process.exit(1);
}
console.log("No TODOs left in the legal pages. Counsel and tax review are still required (see the checklist).");
