import { describe, expect, it } from "vitest";
import { parseManifest } from "../src/lib/books/manifest";
import { advanceAfterSend, decideTonight, lessonOf, type BookState, type SeqBook } from "../src/lib/books/policy";
import { coachingFor, ROLE_HELD_BOOKS } from "../src/lib/coaching";
import { routineEmail } from "../src/lib/emails";
import type { Child, Parent, Routine } from "../src/lib/db/schema";

const HEADER = "book_id,week,night,title,pdf,curriculum_reference,school_stage,purpose,format,email_subject,review_gate,sha256";
// Book 439 exactly as the send order gives it (purpose, lesson text and week/night taken from the CSV).
const row439 = `439,63,5,A Bed for a Kitten,Nightly Books/Week 63/439_A_Bed_for_a_Kitten.pdf,Review through 125,K,Child-read story,Foldable mini-book; Letter landscape,Review,review,dea8db679434`;

describe("Review through N: the review slot waits for the lesson gate", () => {
  it("parses the review slot as lesson N, and keeps other unknown text unsendable", () => {
    expect(lessonOf({ curriculumReference: "Review through 125" })).toBe(125);
    expect(lessonOf({ curriculumReference: "125" })).toBe(125);
    expect(lessonOf({ curriculumReference: "Review" })).toBe(Number.POSITIVE_INFINITY);
    expect(lessonOf({ curriculumReference: "Review through" })).toBe(Number.POSITIVE_INFINITY);
    expect(lessonOf({ curriculumReference: "" })).toBe(Number.POSITIVE_INFINITY);
  });

  it("the 439 row from the send order parses with its review lesson", () => {
    const [book] = parseManifest(`${HEADER}\n${row439}`);
    expect(book.bookId).toBe("439");
    expect(book.curriculumReference).toBe("Review through 125");
    expect(lessonOf(book)).toBe(125);
  });

  const lesson124: SeqBook = { bookId: "436", curriculumReference: "124", week: 63, night: 4, title: "Lesson 124 book" };
  const b439: SeqBook = { bookId: "439", curriculumReference: "Review through 125", week: 63, night: 5, title: "A Bed for a Kitten" };
  const seq = [lesson124, b439];
  const state = (allowed: number): BookState => ({ placementMode: "lesson", placementLesson: 124, allowedThroughLesson: allowed, bookCursor: 1, bookPaused: false, bookRepeat: false, lastBook: lesson124 });

  it("before the gate is confirmed (taught through 124), 439 is not sent: the last book is reviewed instead", () => {
    const d = decideTonight(seq, state(124));
    expect(d.action).toBe("review");
    expect(d.action === "review" && d.book.bookId).toBe("436");
  });

  it("once the teacher confirms lesson 125, 439 is sent in its slot and the cursor moves past it", () => {
    const d = decideTonight(seq, state(125));
    expect(d.action).toBe("send");
    expect(d.action === "send" && d.book.bookId).toBe("439");
    expect(advanceAfterSend(1, d, seq)).toBe(2);
  });
});

describe("book 037: no silent independent-reading instruction while its role is under review", () => {
  it("037 is on the held list, and its coaching asks for reading together", () => {
    expect(ROLE_HELD_BOOKS.has("037")).toBe(true);
    const c = coachingFor({ hasBook: true, bookId: "037", purpose: "Child-read story", bookTitle: "Tam Sat at a Mat", bookAction: "send" });
    expect(c.roles).toMatch(/together/);
    expect(`${c.action} ${c.roles}`).not.toMatch(/child reads this|reads (this|it) (on|by) (their|themself)|on their own|by themselves|independent|read alone/i);
    expect(c.skillKnown).toBe(false);
  });

  it("the 037 email does not tell the child to read alone, while another child-read book still does", () => {
    const parent = { id: "p", email: "x@example.com", timezone: "America/Toronto" } as unknown as Parent;
    const child = { id: "c", firstName: "Maya" } as unknown as Child;
    const links = { pdf: "https://app.test/r/t", screen: "https://app.test/r/t?format=screen", book: "https://app.test/b/t?e=1&s=x", phone: "https://app.test/b/t?e=1&s=x&view=phone", feedback: (v: string) => `https://app.test/f/${v}` };
    const base = { forDate: "2026-12-15", mode: "standard", bookAction: "send", sparkWords: [], story: null } as const;
    const held = routineEmail({ parent, child, routine: { ...base, bookId: "037" } as unknown as Routine, links, bookPurpose: "Child-read story", bookTitle: "Tam Sat at a Mat" });
    expect(held.html).not.toContain("Your child reads this one to you");
    expect(held.html).toContain("being checked");
    const other = routineEmail({ parent, child, routine: { ...base, bookId: "025" } as unknown as Routine, links, bookPurpose: "Child-read story", bookTitle: "Sit, Pip!" });
    expect(other.html).toContain("reads this one to you");
  });
});
