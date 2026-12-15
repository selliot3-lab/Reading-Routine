import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { phoneReaderHtml } from "../src/lib/books/phone";

const pages = [
  { label: "Cover", role: "Cover", alt: "Alligator Al, cover.", text: "", url: "https://storage.test/s/cover?t=1" },
  { label: "Page 1 of 7", role: "Child says the sounds", alt: "Alligator Al, page 1.", text: "Listen and chomp", url: "https://storage.test/s/1?t=1" },
  { label: "Page 2 of 7", role: "Child says the sounds", alt: "Alligator Al, page 2.", text: "Find and say", url: "https://storage.test/s/2?t=1" },
];

describe("Read on my phone page", () => {
  it("shows the pages in reading order, each with alt text and a text version", () => {
    const html = phoneReaderHtml({ title: "Alligator Al", pages, pdfUrl: "/b/tok?e=1&s=x" });
    const order = ["Cover", "Page 1 of 7", "Page 2 of 7"].map((l) => html.indexOf(l));
    expect(order[0]).toBeGreaterThan(-1);
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    expect(html).toContain('alt="Alligator Al, page 1."');
    expect(html).toContain('<p class="sr-only">Listen and chomp</p>');
  });

  it("is mobile-first: viewport, English, full-width images, no fixed-width page", () => {
    const html = phoneReaderHtml({ title: "Alligator Al", pages, pdfUrl: "/b/tok" });
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('name="viewport" content="width=device-width, initial-scale=1"');
    expect(html).toMatch(/img \{[^}]*width: 100%;[^}]*max-width: 100%/);
    expect(html).toMatch(/main \{ max-width: 640px/);
  });

  it("keeps the printable reachable by its own named control", () => {
    const html = phoneReaderHtml({ title: "Alligator Al", pages, pdfUrl: "/b/tok?e=1&s=x" });
    expect(html).toContain('<a class="button" href="/b/tok?e=1&amp;s=x">Download the printable PDF</a>');
  });

  it("escapes the title and text and never exposes raw storage paths", () => {
    const html = phoneReaderHtml({ title: "<script>x</script>", pages: [{ ...pages[1], text: "<b>hi</b>" }], pdfUrl: "/b/t" });
    expect(html).not.toContain("<script>x</script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&lt;b&gt;hi&lt;/b&gt;");
    expect(html).not.toMatch(/books\/|screens\/|supabase/);
  });

  it("falls back to the PDF with a clear message when no verified pages exist", () => {
    const html = phoneReaderHtml({ title: "Sit, Pip!", pages: null, pdfUrl: "/b/tok?e=1&s=x" });
    expect(html).toContain("Read on my phone is not ready for this book yet");
    expect(html).toContain("Download the printable PDF");
    expect(html).not.toContain("<figure>");
  });
});

describe("panel layout guard", () => {
  it("only book 001 has a checked foldable layout; every other foldable falls back", () => {
    const layouts = JSON.parse(readFileSync("content/screen-layouts.json", "utf8"));
    expect(layouts["foldable-8-panel-letter-landscape"].verifiedBooks).toEqual(["001"]);
    expect(layouts["foldable-8-panel-letter-landscape"].readingOrder).toEqual(["cover", "1", "2", "3", "4", "5", "6", "7"]);
  });
});

describe("the email's Read on my phone choice", () => {
  it("links to the same signed book link with view=phone, and no storage path", async () => {
    const { routineEmail } = await import("../src/lib/emails");
    const parent = { id: "p", email: "x@example.com", timezone: "America/Toronto" } as never;
    const child = { id: "c", firstName: "Maya" } as never;
    const routine = { forDate: "2026-12-15", mode: "standard", sparkWords: [], story: null, bookAction: "send" } as never;
    const e = routineEmail({
      parent,
      child,
      routine,
      links: { pdf: "https://app.test/r/t", screen: "https://app.test/r/t?format=screen", book: "https://app.test/b/t?e=1&s=x", phone: "https://app.test/b/t?e=1&s=x&view=phone", feedback: (v) => `https://app.test/f/${v}` },
      bookPurpose: "Phonics",
      bookTitle: "Alligator Al",
    });
    expect(e.html).toContain("Read on my phone");
    expect(e.html).toContain("https://app.test/b/t?e=1&amp;s=x&amp;view=phone");
    expect(e.html).not.toMatch(/supabase|storage\/v1|books\//);
  });
});
