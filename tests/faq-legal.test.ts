import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { FAQ } from "../src/lib/faq";

const REQUIRED = ["nightly", "print-ahead", "start", "repeat-pause", "unita", "which-turn", "own-read-aloud", "iphone", "printer", "cancel", "nickname"];
const allText = FAQ.map((f) => [f.question, ...f.answer].join(" ")).join(" ");

describe("FAQ", () => {
  it("answers every question Sarah asked", () => {
    expect(FAQ.map((f) => f.id).sort()).toEqual([...REQUIRED].sort());
  });

  it("makes no guarantees, official claims, prices or endorsements", () => {
    expect(allText).not.toMatch(/guarantee|is an official (UFLI|partner)|we are endorsed|\$\d/i);
    expect(allText).toMatch(/does not promise that any child will learn to read/);
    expect(allText).toMatch(/not made by, endorsed by, or affiliated with UFLI/);
  });

  it("labels features that are not built yet as not available", () => {
    for (const f of FAQ.filter((x) => x.status === "coming")) expect(f.answer.join(" ")).toMatch(/Not yet|not yet|planned|only after|until/);
  });

  it("states the iPhone printing answer as unverified, not as steps", () => {
    const iphone = FAQ.find((f) => f.id === "iphone")!;
    expect(iphone.status).toBe("coming");
    expect(iphone.answer.join(" ")).toMatch(/not yet tested/);
  });
});

describe("legal drafts", () => {
  const pages = ["src/app/terms/page.tsx", "src/app/privacy/page.tsx", "src/app/cancellation/page.tsx"];
  it("are marked preview-only, noindex and carry visible TODOs", () => {
    for (const p of pages) {
      const s = readFileSync(p, "utf8");
      expect(s).toMatch(/robots: \{ index: false/);
      expect(s).toMatch(/LegalPage/);
      expect(s.match(/\[TODO:/g)?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it("keep the consumer-rights and no-waiver wording", () => {
    const terms = readFileSync("src/app/terms/page.tsx", "utf8");
    const cancel = readFileSync("src/app/cancellation/page.tsx", "utf8");
    expect(terms).toMatch(/Nothing in these terms takes away any right/);
    expect(cancel).toMatch(/Nothing here waives any refund or consumer right/);
    expect(cancel).toMatch(/Pausing does not cancel|Pausing does not cancel your billing/);
  });

  it("the launch gate refuses to pass while TODOs remain", () => {
    let failed = false;
    try {
      execFileSync("npx", ["tsx", "scripts/check-launch.ts"], { stdio: "pipe" });
    } catch {
      failed = true;
    }
    expect(failed).toBe(true);
  });
});
