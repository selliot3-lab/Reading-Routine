import { describe, expect, it } from "vitest";
import { undecodableWords } from "../src/lib/curriculum";
import { DEMO_STORY, LOCKED_LEVEL, LOCKED_READER, lockedCoaching } from "../src/lib/testNight/fixture";

describe("Test one night fixture", () => {
  it("the locked reader only uses words taught by its fixed level", () => {
    const text = LOCKED_READER.sentences.join(" ");
    expect(undecodableWords(text, LOCKED_LEVEL)).toEqual([]);
  });

  it("the story has exactly two vocabulary words, each used in the text", () => {
    expect(DEMO_STORY.vocab).toHaveLength(2);
    const text = DEMO_STORY.paragraphs.join(" ").toLowerCase();
    for (const v of DEMO_STORY.vocab) expect(text).toContain(v.word.toLowerCase());
  });

  it("the story ends with one talk prompt", () => {
    expect(DEMO_STORY.talkQuestion.endsWith("?")).toBe(true);
    expect(DEMO_STORY.talkQuestion.match(/\?/g)).toHaveLength(2);
  });

  it("the coaching cue is the exact phonics cue from the coaching code", () => {
    expect(lockedCoaching().action).toBe(
      "Point at the spelling, say each sound, blend the sounds together, then reread the line. If it's still tricky, say the word together.",
    );
    expect(lockedCoaching().skillKnown).toBe(true);
  });
});
