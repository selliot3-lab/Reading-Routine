import { describe, expect, it } from "vitest";
import { STORIES, checkGrownUpStory, chooseGrownUp, cleanNickname, cleanInterest, GENERIC_HERO, render, PRESET_INTERESTS } from "../src/lib/story/grownUp";

const ids = (x: { storyId: string }[]) => x.map((s) => s.storyId);

describe("grown-up story inventory", () => {
  it("has 6 default and 8 interest stories, all passing the content rules", () => {
    expect(STORIES.filter((s) => s.kind === "default")).toHaveLength(6);
    expect(STORIES.filter((s) => s.kind === "interest")).toHaveLength(PRESET_INTERESTS.length);
    for (const s of STORIES) expect({ id: s.id, issues: checkGrownUpStory(s) }).toEqual({ id: s.id, issues: [] });
  });

  it("every interest has its own story", () => {
    for (const i of PRESET_INTERESTS) expect(STORIES.some((s) => s.interest === i.id)).toBe(true);
  });

  it("ships unapproved until the founder reviews them", () => {
    expect(STORIES.every((s) => s.approved === false)).toBe(true);
  });
});

describe("choosing a story each night", () => {
  const pool = STORIES.map((s) => ({ ...s, approved: true }));

  it("a new day with no customisation gets a reviewed default story with the generic hero", () => {
    const s = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 0, pool });
    expect(s.personalised).toBe(false);
    expect(s.paragraphs.join(" ")).toContain("the explorer");
    expect(s.vocab).toHaveLength(2);
    expect(s.talkQuestion.endsWith("?")).toBe(true);
  });

  it("rotation moves through the defaults and avoids the last five", () => {
    const seen: string[] = [];
    for (let day = 0; day < 6; day++) seen.push(...ids([chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: seen.slice(-5).reverse(), swap: 0, dayIndex: day, pool })]));
    expect(new Set(seen).size).toBe(6);
  });

  it("a customised day uses the chosen interest story with the nickname", () => {
    const s = chooseGrownUp({ interest: "space", nickname: "Ada", personal: true, recentIds: [], swap: 0, dayIndex: 3, pool });
    expect(s.storyId).toBe("interest-space");
    expect(s.personalised).toBe(true);
    expect(s.paragraphs.join(" ")).toContain("Ada");
    expect(s.paragraphs.join(" ")).not.toContain("{hero}");
  });

  it("a personalised request with no valid interest falls back to the generic default", () => {
    const s = chooseGrownUp({ interest: "dragons", nickname: "Ada", personal: true, recentIds: [], swap: 0, dayIndex: 0, pool });
    expect(s.personalised).toBe(false);
  });

  it("swap moves to another default story", () => {
    const a = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 0, pool });
    const b = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 1, dayIndex: 0, pool });
    expect(a.storyId).not.toBe(b.storyId);
  });

  it("refuses to send when no reviewed default story is approved", () => {
    expect(() => chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: [], swap: 0, dayIndex: 0 })).toThrow(/approved/);
  });

  it("a hard-night repeat still keeps the story: choosing one never depends on child practice", () => {
    const s = chooseGrownUp({ interest: null, nickname: null, personal: false, recentIds: ["default-mitten-parade"], swap: 0, dayIndex: 0, pool });
    expect(s.storyId).not.toBe("default-mitten-parade");
  });
});

describe("nicknames and escaping", () => {
  it("accepts plain names and rejects anything else", () => {
    expect(cleanNickname("Ada")).toBe("Ada");
    expect(cleanNickname("Zoë-Ann")).toBe("Zoë-Ann");
    expect(cleanNickname("  Sam  ")).toBe("Sam");
    expect(cleanNickname("")).toBeNull();
    expect(cleanNickname(null)).toBeNull();
    expect(cleanNickname("<script>")).toBeNull();
    expect(cleanNickname("a@b.ca")).toBeNull();
    expect(cleanNickname("http://x")).toBeNull();
    expect(cleanNickname("Ada2")).toBeNull();
    expect(cleanNickname("Bartholomew Jonathan")).toBeNull();
  });

  it("never lets a nickname break out of the template", () => {
    const s = render(STORIES[0], "$& {Hero} $1");
    expect(s.paragraphs.join(" ")).toContain("$& {Hero} $1");
  });

  it("interests must be a preset id", () => {
    expect(cleanInterest("space")).toBe("space");
    expect(cleanInterest("Space; DROP")).toBeNull();
    expect(GENERIC_HERO).toBe("the explorer");
  });
});
