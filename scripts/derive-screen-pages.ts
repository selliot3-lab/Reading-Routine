/**
 * Owner-side: derives phone pages from ONE printable PDF. The source PDF is
 * only read: its bytes are checked before and after, and the derived PNGs go to
 * a separate folder. Nothing here is committed to Git.
 *
 *   npx tsx scripts/derive-screen-pages.ts --pdf <file.pdf> --book <bookId> \
 *     --purpose "<send-order purpose>" --format "<send-order format>" \
 *     --title "<title>" --out <folder> [--layout content/screen-layouts.json] [--upload] [--verified]
 *
 * --verified records that the owner has checked the derived pages against the
 * printable. Without it the phone view is not offered for that book.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROLE_HELD_BOOKS } from "../src/lib/coaching";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

export type ScreenPage = { n: number; key: string; label: string; role: string; alt: string; text: string };

/** The role the child or grown-up has tonight, from the send-order purpose. */
export function roleFor(purpose: string, bookId = ""): string {
  if (ROLE_HELD_BOOKS.has(bookId)) return "Read together (print role under review)";
  const p = purpose.toLowerCase();
  if (p.includes("assisted")) return "Grown-up reads this page aloud";
  if (p.includes("child")) return "Child reads this page to the grown-up";
  if (p.includes("heart")) return "Child reads the heart word, grown-up helps";
  if (p.includes("phonics") || p.includes("sound")) return "Child says the sounds, grown-up points at the letters";
  return "Read together";
}

function main() {
  const pdf = arg("--pdf");
  const bookId = arg("--book");
  const out = arg("--out");
  if (!pdf || !bookId || !out) {
    console.error("Usage: --pdf <file> --book <id> --out <folder> [--purpose ...] [--format ...] [--title ...] [--layout ...] [--verified]");
    process.exit(1);
  }
  const source = resolve(pdf);
  const before = sha(source);
  const purpose = arg("--purpose") ?? "";
  const format = arg("--format") ?? "";
  const title = arg("--title") ?? bookId;
  const foldable = format.startsWith("Foldable");
  const layouts = JSON.parse(readFileSync(resolve(arg("--layout") ?? "content/foldable-layouts.json"), "utf8"));

  const folder = resolve(out, bookId);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });

  const info = run("pdfinfo", [source]);
  const pages = Number(/Pages:\s+(\d+)/.exec(info)?.[1] ?? 0);
  if (pages < 1) throw new Error("No pages found in the PDF");

  const pageImages: { n: number; file: string; text: string }[] = [];
  for (let n = 1; n <= pages; n++) {
    const base = join(folder, `page-${n}`);
    run("pdftoppm", ["-png", "-r", "110", "-f", String(n), "-l", String(n), "-singlefile", source, base]);
    const text = run("pdftotext", ["-f", String(n), "-l", String(n), "-layout", source, "-"]).replace(/\s+/g, " ").trim();
    pageImages.push({ n, file: `${base}.png`, text });
  }

  let screenPages: ScreenPage[] = [];
  let note = "";
  if (foldable) {
    // A foldable sheet is cut into eight panels using the owner's geometry audit,
    // which binds each layout to the exact source SHA-256. A mismatch stops the run.
    const entry = layouts.layouts?.[bookId];
    const order = ["cover", "1", "2", "3", "4", "5", "6", "7"];
    if (pages !== 1) throw new Error(`A foldable sheet should be one PDF page, found ${pages}. Stop and check the file.`);
    if (!entry) {
      note = "No audited layout for this book. Phone view is not available for it; the PDF is the only reading copy.";
    } else if (entry.sha256 !== before) {
      throw new Error("The source PDF does not match the audited SHA-256 for this book. Stop: the layout does not apply.");
    } else {
      const [pw] = run("identify", ["-format", "%w %h", pageImages[0].file]).trim().split(" ").map(Number);
      // PDF points to pixels at the render resolution (110 dpi).
      const scale = pw / Number(run("pdfinfo", [source]).match(/Page size:\s+([\d.]+) x/)?.[1] ?? pw);
      entry.panels.forEach((panel: { clipPt: number[]; rotateClockwise: number }, i: number) => {
        const [x0, y0, x1, y1] = panel.clipPt;
        const file = join(folder, `panel-${i + 1}.png`);
        const crop = `${Math.round((x1 - x0) * scale)}x${Math.round((y1 - y0) * scale)}+${Math.round(x0 * scale)}+${Math.round(y0 * scale)}`;
        const rotate = panel.rotateClockwise ? ["-rotate", String(panel.rotateClockwise)] : [];
        run("convert", [pageImages[0].file, "-crop", crop, "+repage", ...rotate, file]);
        const key = order[i];
        screenPages.push({
          n: i + 1,
          key: `screens/${bookId}/${i + 1}.png`,
          label: key === "cover" ? "" : `Page ${key} of 7`,
          role: key === "cover" ? "Front cover" : roleFor(purpose, bookId),
          alt: `${title}, ${key === "cover" ? "front cover" : `page ${key}`}.`,
          text: "",
        });
      });
      note = "Panels cut from the audited geometry (checked against the exact source SHA-256). Visual sampling is still required before phone use.";
    }
  } else {
    screenPages = pageImages.map((p) => ({
      n: p.n,
      key: `screens/${bookId}/${p.n}.png`,
      label: `Page ${p.n} of ${pages}`,
      role: roleFor(purpose, bookId),
      alt: `${title}, page ${p.n} of ${pages}. ${roleFor(purpose, bookId)}.`,
      text: p.text,
    }));
  }

  const manifest = {
    bookId,
    title,
    purpose,
    format,
    sourceSha256: before,
    verified: process.argv.includes("--verified") && screenPages.length > 0,
    note,
    pages: screenPages,
  };
  writeFileSync(join(folder, "screen.json"), JSON.stringify(manifest, null, 2));

  // The source PDF must not change. Refuse to leave a changed print file behind.
  if (sha(source) !== before) throw new Error("The source PDF changed while deriving. Stop and investigate.");
  console.log(`Derived ${screenPages.length} phone page(s) for ${bookId}. verified=${manifest.verified}. ${note}`);
  console.log(`Source PDF unchanged (sha256 ${before.slice(0, 12)}…). Output: ${folder}`);
}

main();
