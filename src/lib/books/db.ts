import { asc, eq } from "drizzle-orm";
import { db, schema } from "../db";
import type { SeqBook } from "./policy";

export type SequenceBook = SeqBook & { storageKey: string };

/** The imported nightly books, in send order. Alternates are never included. */
export async function loadBookSequence(): Promise<SequenceBook[]> {
  const rows = await db.query.bookFiles.findMany({
    where: eq(schema.bookFiles.kind, "nightly"),
    orderBy: [asc(schema.bookFiles.week), asc(schema.bookFiles.night)],
  });
  return rows.map((r) => ({
    bookId: r.bookId,
    curriculumReference: r.curriculumReference,
    week: r.week,
    night: r.night,
    title: r.title,
    storageKey: r.storageKey,
  }));
}
