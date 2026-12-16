/**
 * Private book import. Dry-run by default; nothing is uploaded or written to
 * the database unless --upload is passed.
 *
 *   npx tsx scripts/import-books.ts --csv path/to/Reading_Routine_Send_Order.csv \
 *     --from path/to/folder-with-the-13-zips [--upload]
 *
 * PDF bytes are read from the ZIPs, extracted into a fresh temporary folder,
 * checked against the CSV (presence and SHA-256), and only then uploaded to the
 * PRIVATE bucket named by BOOKS_BUCKET. Nothing is committed to Git and nothing
 * is made public. Alternates are imported as storage records but are never
 * selected for the nightly schedule.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename, resolve } from "node:path";
import { parseManifest, validateManifest, bookStorageKey, type BookRow } from "../src/lib/books/manifest";
import { booksStorageConfigured, uploadBook } from "../src/lib/books/storage";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function main() {
  const csvPath = arg("--csv");
  const fromDir = arg("--from");
  const upload = process.argv.includes("--upload");
  if (!csvPath || !fromDir) {
    console.error("Usage: tsx scripts/import-books.ts --csv <send-order.csv> --from <zip folder> [--upload]");
    process.exit(1);
  }

  const rows: BookRow[] = parseManifest(readFileSync(resolve(csvPath), "utf8"));
  const problems = validateManifest(rows);
  if (problems.length) {
    console.error("Manifest problems:\n - " + problems.join("\n - "));
    process.exit(1);
  }

  // Extract every ZIP into a fresh, empty directory. Never run anything from it.
  const extractDir = mkdtempSync(join(tmpdir(), "rr-books-"));
  const zips = readdirSync(resolve(fromDir)).filter((f) => f.toLowerCase().endsWith(".zip"));
  for (const z of zips) {
    execFileSync("unzip", ["-q", "-o", join(resolve(fromDir), z), "-d", extractDir], { stdio: "inherit" });
  }
  const found = new Map<string, string>();
  for (const f of listFiles(extractDir)) {
    if (f.toLowerCase().endsWith(".pdf")) found.set(basename(f), f);
  }

  // --only: PROOF ONLY. Checks and imports just the listed book IDs. The release import has no --only.
  const only = arg("--only")?.split(",").map((s) => s.trim()).filter(Boolean);
  const scope = only ? rows.filter((r) => only.includes(r.bookId)) : rows;
  if (only) console.log(`PROOF SUBSET: ${scope.length} of ${rows.length} rows (${only.join(", ")}). Not the full library.`);

  const missing: string[] = [];
  const badHash: string[] = [];
  const plan: { row: BookRow; path: string; bytes: Buffer }[] = [];
  for (const row of scope) {
    const path = found.get(basename(row.pdf));
    if (!path) {
      missing.push(row.pdf);
      continue;
    }
    const bytes = readFileSync(path);
    if (sha256(bytes) !== row.sha256) {
      badHash.push(row.pdf);
      continue;
    }
    plan.push({ row, path, bytes });
  }

  const nightly = plan.filter((p) => p.row.kind === "nightly").length;
  const alternates = plan.filter((p) => p.row.kind === "alternate").length;
  console.log(`CSV rows: ${rows.length}. ZIPs read: ${zips.length}. PDFs verified: ${plan.length} (nightly ${nightly}, alternates ${alternates}).`);
  if (missing.length) console.log(`Missing PDFs (${missing.length}): ${missing.join(", ")}`);
  if (badHash.length) console.log(`SHA-256 mismatches (${badHash.length}): ${badHash.join(", ")}`);

  if (missing.length || badHash.length) {
    console.error("Stopping: fix the files before importing.");
    process.exit(1);
  }
  if (!upload) {
    console.log("Dry run only. Re-run with --upload to write to the private bucket and the database.");
    return;
  }
  if (!booksStorageConfigured()) {
    console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (server-side only) before uploading.");
    process.exit(1);
  }

  // Lazy imports so a dry run needs no database.
  const { db, schema } = await import("../src/lib/db");
  let done = 0;
  for (const { row, bytes } of plan) {
    const key = bookStorageKey(row.bookId);
    await uploadBook({ key, bytes: new Uint8Array(bytes) });
    const values = {
      bookId: row.bookId,
      kind: row.kind,
      week: row.week,
      night: row.night,
      title: row.title,
      pdfPath: row.pdf,
      curriculumReference: row.curriculumReference,
      purpose: row.purpose,
      format: row.format,
      emailSubject: row.emailSubject,
      reviewGate: row.reviewGate,
      storageKey: key,
      sha256: row.sha256,
      bytes: bytes.length,
      importedAt: new Date(),
    };
    await db
      .insert(schema.bookFiles)
      .values(values)
      .onConflictDoUpdate({ target: schema.bookFiles.bookId, set: values });
    done++;
    if (done % 50 === 0) console.log(`Uploaded ${done}/${plan.length}`);
  }
  console.log(`Imported ${done} books into the private bucket and book_files table.`);
  // The database pool would otherwise keep the process alive.
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
