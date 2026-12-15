import { describe, expect, it } from "vitest";
import { advanceAfterSend, decideTonight, lessonOf, nextLessonAfter, placeAtLesson, placeFromStart, type BookState } from "../src/lib/books/policy";
import type { BookRow } from "../src/lib/books/manifest";

// A small send order: lessons 1, 1, 2, 2, 3 (a review book sits among them), 4.
const book = (id: string, lesson: string, week = 1, night = 1): BookRow => ({
  bookId: id, kind: "nightly", week, night, title: id, pdf: "", curriculumReference: lesson,
  purpose: "", format: "", emailSubject: "", reviewGate: "", sha256: "",
});
const seq = [book("001", "1", 1, 1), book("002", "1", 1, 2), book("003", "2", 1, 3), book("004", "2", 1, 4), book("005", "3", 1, 5), book("006", "4", 1, 6)];

const base: BookState = { placementMode: null, placementLesson: null, allowedThroughLesson: null, bookCursor: 0, bookPaused: false, bookRepeat: false, lastBook: null };
const placed = (over: Partial<BookState>): BookState => ({ ...base, placementMode: "start", allowedThroughLesson: 1, ...over });

describe("placement is explicit", () => {
  it("never sends a book to a child who hasn't been placed", () => {
    expect(decideTonight(seq, base)).toEqual({ action: "none", reason: "not-placed" });
  });
  it("'unsure' sends nothing until a teacher check", () => {
    expect(decideTonight(seq, { ...base, placementMode: "unsure" })).toEqual({ action: "none", reason: "teacher-check" });
  });
  it("start sends the first book in lesson order", () => {
    const p = placeFromStart(seq);
    expect(decideTonight(seq, placed({ bookCursor: p.bookCursor, allowedThroughLesson: p.allowedThroughLesson }))).toEqual({ action: "send", book: seq[0] });
  });
  it("a lesson choice starts at that lesson's first book, in order", () => {
    const p = placeAtLesson(seq, 2);
    expect(p.bookCursor).toBe(2);
    expect(decideTonight(seq, { ...base, placementMode: "lesson", ...p })).toEqual({ action: "send", book: seq[2] });
  });
  it("refuses a lesson that isn't in the send order", () => {
    expect(() => placeAtLesson(seq, 99)).toThrow();
  });
});

describe("advancing", () => {
  it("moves the cursor only when a book is sent", () => {
    const d = decideTonight(seq, placed({}));
    expect(advanceAfterSend(0, d, seq)).toBe(1);
  });
  it("a missed night (nothing sent) leaves the cursor where it was", () => {
    const d = decideTonight(seq, placed({ bookCursor: 2, allowedThroughLesson: 2 }));
    expect(advanceAfterSend(2, { action: "none", reason: "paused" }, seq)).toBe(2);
    expect(d.action).toBe("send");
  });
});

describe("untaught lessons are never sent", () => {
  it("a book from a later lesson is replaced by a review of the last taught book", () => {
    const d = decideTonight(seq, placed({ bookCursor: 4, allowedThroughLesson: 2, lastBook: seq[3] }));
    expect(d).toEqual({ action: "review", book: seq[3], reason: "untaught-lesson" });
    expect(advanceAfterSend(4, d, seq)).toBe(4);
  });
  it("a review night can't be the untaught book itself", () => {
    const d = decideTonight(seq, placed({ bookCursor: 4, allowedThroughLesson: 2, lastBook: null }));
    expect(d).toEqual({ action: "none", reason: "no-review-book" });
  });
  it("confirming the next lesson unlocks it", () => {
    expect(nextLessonAfter(seq, 2)).toBe(3);
    const d = decideTonight(seq, placed({ bookCursor: 4, allowedThroughLesson: 3, lastBook: seq[3] }));
    expect(d).toEqual({ action: "send", book: seq[4] });
  });
});

describe("pause and repeat", () => {
  it("pause stops everything, with no movement", () => {
    expect(decideTonight(seq, placed({ bookPaused: true, bookCursor: 1 }))).toEqual({ action: "none", reason: "paused" });
  });
  it("repeat sends the same book again and doesn't advance", () => {
    const d = decideTonight(seq, placed({ bookCursor: 2, allowedThroughLesson: 2, bookRepeat: true, lastBook: seq[1] }));
    expect(d).toEqual({ action: "repeat", book: seq[1] });
    expect(advanceAfterSend(2, d, seq)).toBe(2);
  });
  it("repeat without a last book falls through to the normal next book", () => {
    expect(decideTonight(seq, placed({ bookRepeat: true, lastBook: null }))).toEqual({ action: "send", book: seq[0] });
  });
});

describe("end of sequence and lesson numbers", () => {
  it("stops cleanly after the last book", () => {
    expect(decideTonight(seq, placed({ bookCursor: seq.length, allowedThroughLesson: 9 }))).toEqual({ action: "none", reason: "finished" });
  });
  it("treats a non-numeric lesson as never sendable", () => {
    expect(lessonOf({ curriculumReference: "" })).toBe(Number.POSITIVE_INFINITY);
  });
});
