/**
 * The send order for the printed books (Reading_Routine_Send_Order.csv).
 * Nightly books run in order by week and night; the nine ALT books are
 * optional alternates and are never part of the automatic nightly sequence.
 */

export type BookKind = "nightly" | "alternate";

export type BookRow = {
  /** Kept as a string so leading zeros survive ("001", "ALT01"). */
  bookId: string;
  kind: BookKind;
  week: number | null;
  night: number | null;
  title: string;
  /** Path inside the delivered ZIPs, e.g. "Nightly Books/Week 01/001_Alligator_Al.pdf". */
  pdf: string;
  curriculumReference: string;
  purpose: string;
  format: string;
  emailSubject: string;
  reviewGate: string;
  sha256: string;
};

export const EXPECTED_TOTAL = 457;
export const EXPECTED_NIGHTLY = 448;
export const EXPECTED_ALTERNATES = 9;
export const NIGHTS_PER_WEEK = 7;
export const WEEKS = 64;

/** RFC 4180 CSV parser: quoted fields may contain commas and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    if (row.some((f) => f !== "")) rows.push(row);
  }
  return rows;
}

/** Parses the send-order CSV into BookRows. Throws on a malformed header or row. */
export function parseManifest(csvText: string): BookRow[] {
  const [header, ...body] = parseCsv(csvText);
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`Send order is missing the "${name}" column`);
    return i;
  };
  const idx = {
    bookId: col("book_id"),
    week: col("week"),
    night: col("night"),
    title: col("title"),
    pdf: col("pdf"),
    curriculumReference: col("curriculum_reference"),
    purpose: col("purpose"),
    format: col("format"),
    emailSubject: col("email_subject"),
    reviewGate: col("review_gate"),
    sha256: col("sha256"),
  };
  return body.map((r, n) => {
    const get = (i: number) => (r[i] ?? "").trim();
    const bookId = get(idx.bookId);
    const week = get(idx.week);
    const night = get(idx.night);
    const nightly = /^\d+$/.test(week) && /^\d+$/.test(night);
    if (!bookId) throw new Error(`Row ${n + 2} has no book_id`);
    if (!nightly && !/^ALT\d+$/.test(bookId)) throw new Error(`Row ${n + 2}: ${bookId} is neither a nightly book nor an ALT alternate`);
    return {
      bookId,
      kind: nightly ? "nightly" : "alternate",
      week: nightly ? Number(week) : null,
      night: nightly ? Number(night) : null,
      title: get(idx.title),
      pdf: get(idx.pdf),
      curriculumReference: get(idx.curriculumReference),
      purpose: get(idx.purpose),
      format: get(idx.format),
      emailSubject: get(idx.emailSubject),
      reviewGate: get(idx.reviewGate),
      sha256: get(idx.sha256).toLowerCase(),
    };
  });
}

/** Checks the manifest against the counts and rules in the handoff. Returns the problems found. */
export function validateManifest(rows: BookRow[]): string[] {
  const problems: string[] = [];
  if (rows.length !== EXPECTED_TOTAL) problems.push(`expected ${EXPECTED_TOTAL} rows, found ${rows.length}`);
  const ids = new Set<string>();
  const slots = new Set<string>();
  for (const r of rows) {
    if (ids.has(r.bookId)) problems.push(`duplicate book_id ${r.bookId}`);
    ids.add(r.bookId);
    if (!/^[0-9a-f]{64}$/.test(r.sha256)) problems.push(`${r.bookId} has no valid sha256`);
    if (!r.pdf.toLowerCase().endsWith(".pdf")) problems.push(`${r.bookId} pdf path is not a PDF`);
    if (r.kind === "nightly") {
      if (r.week! < 1 || r.week! > WEEKS || r.night! < 1 || r.night! > NIGHTS_PER_WEEK) {
        problems.push(`${r.bookId} is outside Weeks 1–${WEEKS}, nights 1–${NIGHTS_PER_WEEK}`);
      }
      const slot = `${r.week}-${r.night}`;
      if (slots.has(slot)) problems.push(`two books share week ${r.week} night ${r.night}`);
      slots.add(slot);
    }
  }
  const nightly = rows.filter((r) => r.kind === "nightly").length;
  const alt = rows.filter((r) => r.kind === "alternate").length;
  if (nightly !== EXPECTED_NIGHTLY) problems.push(`expected ${EXPECTED_NIGHTLY} nightly books, found ${nightly}`);
  if (alt !== EXPECTED_ALTERNATES) problems.push(`expected ${EXPECTED_ALTERNATES} alternates, found ${alt}`);
  return problems;
}

/** The automatic nightly sequence: nightly books only, in week and night order. */
export function nightlySequence(rows: BookRow[]): BookRow[] {
  return rows
    .filter((r) => r.kind === "nightly")
    .sort((a, b) => a.week! - b.week! || a.night! - b.night!);
}

/**
 * The book for a child's nth nightly send, starting from their start book.
 * Returns null once the sequence runs out. Alternates are never returned.
 */
export function bookForNight(sequence: BookRow[], startBookId: string, nightIndex: number): BookRow | null {
  const start = sequence.findIndex((b) => b.bookId === startBookId);
  if (start < 0) throw new Error(`Start book ${startBookId} is not in the nightly sequence`);
  const i = start + nightIndex;
  return i >= 0 && i < sequence.length ? sequence[i] : null;
}

/** Private storage key for a book. Only the server reads it, through signed links. */
export function bookStorageKey(bookId: string): string {
  return `books/${bookId}.pdf`;
}
