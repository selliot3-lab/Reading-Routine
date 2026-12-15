/**
 * Owner-side: uploads one book's derived phone pages to the PRIVATE bucket and
 * records them on the book's row. Only the owner runs this, after checking the
 * pages against the printable.
 *
 *   npx tsx scripts/record-screen-pages.ts --folder <out>/<bookId> [--verified]
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { eq } from "drizzle-orm";
import { uploadBook, booksStorageConfigured } from "../src/lib/books/storage";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const folder = arg("--folder");
  if (!folder) throw new Error("Usage: --folder <out>/<bookId> [--verified]");
  if (!booksStorageConfigured()) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
  const manifest = JSON.parse(readFileSync(join(resolve(folder), "screen.json"), "utf8"));
  if (manifest.pages.length === 0) throw new Error("No phone pages in this folder. Nothing to record.");
  // The derived PNG for page n is named page-n.png (reader) or panel-n.png (foldable).
  const { db, schema } = await import("../src/lib/db");
  for (const page of manifest.pages) {
    const isPanel = manifest.format?.startsWith("Foldable");
    const local = join(resolve(folder), isPanel ? `panel-${page.n}.png` : `page-${page.n}.png`);
    await uploadBook({ key: page.key, bytes: new Uint8Array(readFileSync(local)), contentType: "image/png" });
  }
  await db
    .update(schema.bookFiles)
    .set({ screenPages: manifest.pages, screenVerified: process.argv.includes("--verified") && manifest.verified === true })
    .where(eq(schema.bookFiles.bookId, manifest.bookId));
  console.log(`Recorded ${manifest.pages.length} phone pages for ${manifest.bookId}.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
