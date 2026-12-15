/**
 * Which printed book a child gets tonight. Pure rules, no database access, so
 * they can be tested directly.
 *
 * - Placement is explicit: "start" (from the beginning), "lesson" (the lesson the
 *   teacher says the child is on) or "unsure" (nothing sent until a teacher check).
 *   There is never a silent default to Book 001.
 * - Books go in send order. The cursor only moves when a book is actually sent,
 *   so missed nights, pauses and failed emails never skip anything.
 * - A book from a lesson the teacher hasn't confirmed is never sent. The child
 *   gets their most recent taught book again instead (a review night).
 * - Pausing stops everything. Repeat sends the same book once more without moving on.
 */
export type SeqBook = { bookId: string; curriculumReference: string; week: number | null; night: number | null; title: string };

export type PlacementMode = "start" | "lesson" | "unsure";

/** The state from the child's record that decides tonight's book. */
export type BookState = {
  placementMode: PlacementMode | null;
  placementLesson: number | null;
  allowedThroughLesson: number | null;
  bookCursor: number;
  bookPaused: boolean;
  bookRepeat: boolean;
  /** The book sent most recently, so a repeat or review night can use it. */
  lastBook: SeqBook | null;
};

export type Decision =
  | { action: "send"; book: SeqBook }
  | { action: "repeat"; book: SeqBook }
  | { action: "review"; book: SeqBook; reason: "untaught-lesson" }
  | { action: "none"; reason: "paused" | "not-placed" | "teacher-check" | "finished" | "no-review-book" };

/**
 * The lesson gate a book waits for, from the send order. "125" is lesson 125.
 * "Review through 125" is the review slot after lesson 125, so it waits for the
 * same teacher-confirmed gate as lesson 125. Anything else is never sent.
 */
export function lessonOf(book: Pick<SeqBook, "curriculumReference">): number {
  const m = /^(?:review\s+through\s+)?(\d+)$/i.exec(book.curriculumReference.trim());
  const n = m ? Number(m[1]) : Number.NaN;
  return Number.isInteger(n) && n > 0 ? n : Number.POSITIVE_INFINITY;
}

/** Placement from the start of the sequence. */
export function placeFromStart(seq: SeqBook[]): { bookCursor: number; allowedThroughLesson: number } {
  if (seq.length === 0) throw new Error("No printed books have been imported yet");
  return { bookCursor: 0, allowedThroughLesson: lessonOf(seq[0]) };
}

/** Placement at the lesson the teacher says the child is working on: its first book. */
export function placeAtLesson(seq: SeqBook[], lesson: number): { bookCursor: number; allowedThroughLesson: number } {
  const i = seq.findIndex((b) => lessonOf(b) === lesson);
  if (i < 0) throw new Error(`Lesson ${lesson} is not in the send order`);
  return { bookCursor: i, allowedThroughLesson: lesson };
}

/** The next lesson after `current` in the send order, for when the teacher confirms the child has moved on. */
export function nextLessonAfter(seq: SeqBook[], current: number): number | null {
  let best: number | null = null;
  for (const b of seq) {
    const l = lessonOf(b);
    if (l > current && Number.isFinite(l) && (best === null || l < best)) best = l;
  }
  return best;
}

export function decideTonight(seq: SeqBook[], s: BookState): Decision {
  if (s.bookPaused) return { action: "none", reason: "paused" };
  if (!s.placementMode) return { action: "none", reason: "not-placed" };
  if (s.placementMode === "unsure" || s.allowedThroughLesson === null) return { action: "none", reason: "teacher-check" };

  if (s.bookRepeat && s.lastBook) return { action: "repeat", book: s.lastBook };

  const next = seq[s.bookCursor];
  if (!next) return { action: "none", reason: "finished" };

  if (lessonOf(next) > s.allowedThroughLesson) {
    if (!s.lastBook) return { action: "none", reason: "no-review-book" };
    return { action: "review", book: s.lastBook, reason: "untaught-lesson" };
  }
  return { action: "send", book: next };
}

/** Moves the cursor after a book was really sent. Repeats and reviews don't move it. */
export function advanceAfterSend(cursor: number, decision: Decision, seq: SeqBook[]): number {
  if (decision.action !== "send") return cursor;
  const i = seq.findIndex((b) => b.bookId === decision.book.bookId);
  return i >= 0 ? i + 1 : cursor;
}
