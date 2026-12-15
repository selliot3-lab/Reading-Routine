import { describe, expect, it } from "vitest";
import { routineEmail } from "../src/lib/emails";
import { chooseGrownUp, STORIES } from "../src/lib/story/grownUp";
import type { Child, Parent, Routine } from "../src/lib/db/schema";

// Fixture only: no child or customer data. The grown-up story is from the reviewed library.
const pool = STORIES.map((s) => ({ ...s, approved: true }));
const parent = { id: "p", email: "fixture@example.com", timezone: "America/Toronto" } as unknown as Parent;
const child = { id: "c", firstName: "Maya", age: 6, level: 3, pronouns: "she" } as unknown as Child;
const links = {
  pdf: "https://fixture.test/r/t",
  screen: "https://fixture.test/r/t?format=screen",
  account: "https://fixture.test/account",
  feedback: (v: string) => `https://fixture.test/f/t?v=${v}`,
};

function nightlyRoutine() {
  const story = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 0, pool });
  // Mirrors routine.ts: the two Spark Words are the story's two vocabulary words.
  const sparkWords = story.vocab.map((v) => ({ word: v.word, definition: v.meaning, introTip: "", picture: null, isNew: true }));
  const routine = {
    forDate: "2026-12-16",
    mode: "standard",
    level: 3,
    bookId: null,
    sparkWords,
    story: { storyId: story.storyId, title: story.title, paragraphs: story.paragraphs, talkQuestion: story.talkQuestion, vocab: story.vocab, personalised: false },
  } as unknown as Routine;
  return { story, routine };
}

describe("tonight's email shows one list of two words", () => {
  it("has exactly two story vocabulary words and no second Spark Words list", () => {
    const { story, routine } = nightlyRoutine();
    const e = routineEmail({ parent, child, routine, links });
    expect(story.vocab).toHaveLength(2);
    expect(e.text).toContain("Two words for tonight:");
    expect(e.text).not.toContain("Spark Words:");
    expect(e.html).not.toContain("Spark Words:");
    expect(e.html).not.toContain("Tonight's Spark Words");
    for (const v of story.vocab) expect(e.text).toContain(`${v.word}: ${v.meaning}`);
  });

  it("keeps the grown-up coaching cue in the email", () => {
    const { routine } = nightlyRoutine();
    const e = routineEmail({ parent, child, routine, links });
    expect(e.text).toContain("Say this tonight:");
    expect(e.html).toContain("Grown-up reads:");
  });

  it("chapter mode still lists its own Spark Words", () => {
    const { routine } = nightlyRoutine();
    const chapter = { ...routine, mode: "chapter", story: null } as unknown as Routine;
    const e = routineEmail({ parent, child, routine: chapter, links });
    expect(e.text).toContain("Spark Words:");
  });
});
