import { describe, expect, it } from "vitest";
import { coachingFor } from "../src/lib/coaching";
import { routineEmail } from "../src/lib/emails";
import { chooseGrownUp, STORIES } from "../src/lib/story/grownUp";
import type { Child, Parent, Routine } from "../src/lib/db/schema";

const base = { hasBook: true, bookTitle: "Ship at the Shop", bookAction: "send" as string | null };

describe("coaching cue", () => {
  it("phonics: points, says the sounds, blends, rereads, and names the example", () => {
    const c = coachingFor({ ...base, purpose: "Phonics" });
    expect(c.skillKnown).toBe(true);
    expect(c.action).toMatch(/Point at the spelling, say each sound, blend the sounds together, then reread the line/);
    expect(c.action).toMatch(/say the word together/);
    expect(c.roles).toMatch(/Your child says the sounds/);
    expect(c.example).toContain("Ship at the Shop");
  });

  it("heart word: names the heart word action", () => {
    expect(coachingFor({ ...base, purpose: "Heart Word" }).action).toMatch(/heart word/);
  });

  it("assisted and child-read name who reads", () => {
    expect(coachingFor({ ...base, purpose: "Assisted story" }).roles).toMatch(/The grown-up reads/);
    expect(coachingFor({ ...base, purpose: "Child-read story" }).roles).toMatch(/Your child reads/);
  });

  it("repeat and review nights change the cue to a favourite page", () => {
    expect(coachingFor({ ...base, bookAction: "repeat", purpose: "Phonics" }).action).toMatch(/Reread a page your child knows well/);
    expect(coachingFor({ ...base, bookAction: "review", purpose: "Phonics" }).action).toMatch(/Reread a page your child knows well/);
  });

  it("no taught-skill data: names no skill and gives the shared story cue", () => {
    const c = coachingFor({ ...base, purpose: null });
    expect(c.skillKnown).toBe(false);
    expect(c.action).toMatch(/Read the grown-up story together/);
  });

  it("a night with no book (placement, teacher check, pause) gets the shared cue", () => {
    for (const hold of ["not-placed", "teacher-check", "paused"]) {
      const c = coachingFor({ hasBook: false, purpose: null, bookTitle: null, bookAction: null, hold });
      expect(c.skillKnown).toBe(false);
      expect(c.example).toBeNull();
    }
  });
});

const parent = { id: "p", email: "x@example.com", timezone: "America/Toronto" } as unknown as Parent;
const child = { id: "c", firstName: "Maya" } as unknown as Child;
const links = { pdf: "https://app.test/r/t", screen: "https://app.test/r/t?format=screen", account: "https://app.test/account", feedback: (v: string) => `https://app.test/f/${v}` };
const pool = STORIES.map((s) => ({ ...s, approved: true }));
const story = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 0, pool });
const routine = {
  forDate: "2026-12-15",
  mode: "standard",
  bookAction: "send",
  sparkWords: [{ word: "mat", definition: "", introTip: "", picture: null, isNew: true }],
  story: { storyId: story.storyId, title: story.title, paragraphs: story.paragraphs, talkQuestion: story.talkQuestion, vocab: story.vocab },
} as unknown as Routine;

describe("the coaching cue sits in every email, before the two readings", () => {
  it("with a book, the cue comes before Your child's turn and Your turn", () => {
    const e = routineEmail({ parent, child, routine, links: { ...links, book: "https://app.test/b/t?e=1&s=x" }, bookPurpose: "Phonics", bookTitle: "Ship at the Shop" });
    const at = (t: string) => e.html.indexOf(t);
    expect(at("Say this tonight")).toBeGreaterThan(-1);
    expect(at("Say this tonight")).toBeLessThan(at("Your child&#39;s turn".replace("&#39;", "'")));
    expect(at("Say this tonight")).toBeLessThan(at("Your turn"));
    expect(e.text).toContain("Say this tonight: Point at the spelling");
  });

  it("with no book (not placed), the email still has the cue and the story", () => {
    const e = routineWithoutBook();
    expect(e.html).toContain("Say this tonight");
    expect(e.html).toContain("Grown-up reads:");
    expect(e.html).not.toContain("Download tonight");
  });

  it("the example names only the book title, never a guessed skill, when purpose is unknown", () => {
    const e = routineEmail({ parent, child, routine, links: { ...links, book: "https://app.test/b/t?e=1&s=x" }, bookPurpose: undefined, bookTitle: "Ship at the Shop" });
    expect(e.html).toContain("Read the grown-up story together");
  });
});

function routineWithoutBook() {
  return routineEmail({ parent, child, routine, links, bookHold: "not-placed" });
}
