import { describe, expect, it } from "vitest";
import { routineEmail } from "../src/lib/emails";
import { chooseGrownUp, STORIES } from "../src/lib/story/grownUp";
import { decideTonight, type BookState } from "../src/lib/books/policy";
import type { Child, Parent, Routine } from "../src/lib/db/schema";

const pool = STORIES.map((s) => ({ ...s, approved: true }));
const parent = { id: "p", email: "x@example.com", timezone: "America/Toronto" } as unknown as Parent;
const child = { id: "c", firstName: "Maya" } as unknown as Child;
const links = {
  pdf: "https://app.test/r/t",
  screen: "https://app.test/r/t?format=screen",
  account: "https://app.test/account",
  feedback: (v: string) => `https://app.test/f/t?v=${v}`,
};
const sparkWords = [{ word: "mat", definition: "", introTip: "", picture: null, isNew: true }];

function routineWith(story: ReturnType<typeof chooseGrownUp>, extra: Partial<Routine> = {}): Routine {
  return {
    forDate: "2026-12-15",
    mode: "standard",
    sparkWords,
    story: { storyId: story.storyId, title: story.title, paragraphs: story.paragraphs, talkQuestion: story.talkQuestion, vocab: story.vocab, personalised: story.personalised },
    ...extra,
  } as unknown as Routine;
}

const emailFor = (r: Routine, o: { bookHold?: string; bookFormat?: string; bookPurpose?: string; withBook?: boolean } = {}) =>
  routineEmail({
    parent,
    child,
    routine: r,
    links: o.withBook ? { ...links, book: "https://app.test/b/t?e=1&s=x" } : links,
    bookFormat: o.bookFormat,
    bookPurpose: o.bookPurpose,
    bookHold: o.bookHold,
  });

describe("tonight's email always has the grown-up read-aloud", () => {
  it("a new day with no customisation: child practice and a default story, both labelled", () => {
    const story = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 0, pool });
    const e = emailFor(routineWith(story), { withBook: true, bookFormat: "Foldable mini-book", bookPurpose: "Phonics" });
    expect(e.html).toContain("Your child's turn");
    expect(e.html).toContain("Your turn");
    expect(e.html).toContain("Grown-up reads:");
    expect(e.html).toContain(story.title);
    expect(e.text).toContain("Two words for tonight:");
    expect(e.text).toContain(`${story.vocab[0].word}: ${story.vocab[0].meaning}`);
    expect(e.text).toContain(`Ask: ${story.talkQuestion}`);
    expect(e.html).toContain("Download tonight");
  });

  it("a customised day shows the nickname inside the story and the personalised note", () => {
    const story = chooseGrownUp({ interest: "space", nickname: "Ada", personal: true, recentIds: [], swap: 0, dayIndex: 0, pool });
    const e = emailFor(routineWith(story), { withBook: true, bookPurpose: "Phonics" });
    expect(e.html).toContain("Ada");
    expect(e.html).toContain("personalised version");
    expect(e.text).toContain("Ada");
  });

  it("a hard night or a repeat still includes the story, and no book is changed by the email", () => {
    const story = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 1, pool });
    const e = emailFor(routineWith(story, { bookAction: "repeat" } as Partial<Routine>), { withBook: true, bookPurpose: "Phonics" });
    expect(e.html).toContain("Grown-up reads:");
    expect(e.html).toContain("Hard night?");
  });

  it("missing placement: the story goes out, the child's book is not assigned, and no printable link is shown", () => {
    const story = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 2, pool });
    const e = emailFor(routineWith(story), { bookHold: "not-placed" });
    expect(e.html).toContain("starts once you choose a starting point");
    expect(e.html).not.toContain("Download tonight");
    expect(e.html).not.toContain("Print tonight");
    expect(e.html).toContain("Grown-up reads:");
    expect(e.text).toContain("There is no printable book");
  });

  it("teacher-check and paused nights say so plainly and keep the story", () => {
    const story = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 2, pool });
    expect(emailFor(routineWith(story), { bookHold: "teacher-check" }).html).toContain("Nothing has been assigned");
    expect(emailFor(routineWith(story), { bookHold: "paused" }).html).toContain("is paused");
  });
});

describe("placement decisions never assign a book silently", () => {
  it("an unplaced child gets no book, and an unsure child gets no book", () => {
    const seq = [{ bookId: "001", curriculumReference: "1", week: 1, night: 1, title: "A" }];
    const base: BookState = { placementMode: null, placementLesson: null, allowedThroughLesson: null, bookCursor: 0, bookPaused: false, bookRepeat: false, lastBook: null };
    expect(decideTonight(seq, base)).toEqual({ action: "none", reason: "not-placed" });
    expect(decideTonight(seq, { ...base, placementMode: "unsure" })).toEqual({ action: "none", reason: "teacher-check" });
  });
});
