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

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const sha = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");
const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

export type ScreenPage = { n: number; key: string; label: string; role: string; alt: string; text: string };

/** The role the child or grown-up has tonight, from the send-order purpose. */
export function roleFor(purpose: string): string {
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
  const layouts = JSON.parse(readFileSync(resolve(arg("--layout") ?? "content/screen-layouts.json"), "utf8"));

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
    // A foldable sheet is cut into panels only with a layout that names every panel. Otherwise nothing is derived.
    const layout = layouts["foldable-8-panel-letter-landscape"];
    const order: string[] = layout?.readingOrder ?? [];
    if (pages !== 1) throw new Error(`A foldable sheet should be one PDF page, found ${pages}. Stop and check the file.`);
    const verifiedHere = Array.isArray(layout?.verifiedBooks) && layout.verifiedBooks.includes(bookId);
    if (!verifiedHere || !layout?.panels || order.some((k) => !layout.panels[k])) {
      note = "No verified panel layout for this book. Phone view is not available for it; the PDF is the only reading copy.";
    } else {
      const [pw, ph] = run("identify", ["-format", "%w %h", pageImages[0].file]).trim().split(" ").map(Number);
      const cw = Math.floor(pw / layout.grid.cols);
      const ch = Math.floor(ph / layout.grid.rows);
      order.forEach((panelKey: string, i: number) => {
        const cell = layout.panels[panelKey];
        const file = join(folder, `panel-${i + 1}.png`);
        const crop = `${cw}x${ch}+${cell.col * cw}+${cell.row * ch}`;
        const rotate = cell.rotate ? ["-rotate", String(cell.rotate)] : [];
        run("convert", [pageImages[0].file, "-crop", crop, "+repage", ...rotate, file]);
        screenPages.push({
          n: i + 1,
          key: `screens/${bookId}/${i + 1}.png`,
          label: panelKey === "cover" ? "" : `Page ${panelKey} of 7`,
          role: panelKey === "cover" ? "Front cover" : roleFor(purpose),
          alt: `${title}, ${panelKey === "cover" ? "cover" : `page ${panelKey}`}.`,
          text: "",
        });
      });
      note = `Panels cut from the verified layout (${order.length} in reading order).`;
    }
  } else {
    screenPages = pageImages.map((p) => ({
      n: p.n,
      key: `screens/${bookId}/${p.n}.png`,
      label: `Page ${p.n} of ${pages}`,
      role: roleFor(purpose),
      alt: `${title}, page ${p.n} of ${pages}. ${roleFor(purpose)}.`,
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
