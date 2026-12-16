import type { GrownUpStory } from "../src/lib/story/grownUp";
import { describe, expect, it } from "vitest";
import { chooseGrownUp, STORIES } from "../src/lib/story/grownUp";
import synthetic from "./fixtures/grown-up-stories.synthetic.json";

// All synthetic. Approved means approved only inside this test bank; the real candidates are never approved here.
const bank = synthetic.stories as GrownUpStory[];
const approved = bank.filter((s) => s.approved);

/** Plays a child through n nights with the real chooser and returns the story ids in order. */
function play(nights: number, opts: { interest?: string | null; personal?: boolean; nickname?: string | null; pool?: GrownUpStory[] }) {
  const out: string[] = [];
  for (let day = 0; day < nights; day++) {
    const s = chooseGrownUp({
      pool: opts.pool ?? approved,
      interest: opts.interest ?? null,
      nickname: opts.nickname ?? null,
      personal: opts.personal ?? false,
      played: out.slice().reverse(),
      swap: 0,
      dayIndex: day,
    });
    out.push(s.storyId);
  }
  return out;
}

describe("absence: no interest, or an interest with no approved story", () => {
  it("a child with no interest only ever gets general stories", () => {
    const ids = play(14, {});
    expect(ids.every((id) => id.startsWith("synthetic-general-"))).toBe(true);
  });

  it("an interest with no approved interest story falls back to general, never another interest", () => {
    const pool = approved.filter((s) => s.kind === "default");
    const ids = play(14, { interest: "dinosaurs", personal: true, pool });
    expect(ids.every((id) => id.startsWith("synthetic-general-"))).toBe(true);
  });

  it("a child with an interest is not given another interest's story when their own runs out", () => {
    const ids = play(14, { interest: "music", personal: true });
    expect(ids.filter((id) => id.startsWith("synthetic-") && !id.startsWith("synthetic-general-") && !id.startsWith("synthetic-music-")).length).toBe(0);
  });
});

describe("rotation", () => {
  it("personalised child: their unplayed interest stories come first, then unplayed general stories", () => {
    const ids = play(4, { interest: "animals", personal: true });
    expect(ids.slice(0, 2).every((id) => id.startsWith("synthetic-animals-"))).toBe(true);
    expect(ids.slice(2).every((id) => id.startsWith("synthetic-general-"))).toBe(true);
    expect(new Set(ids).size).toBe(4);
  });

  it("no repeat in the first 14 nights when the approved pool supports it (general only, 16 approved)", () => {
    const ids = play(14, {});
    expect(new Set(ids).size).toBe(14);
  });

  it("no repeat in the first 14 nights for a personalised child when interest + general supports it", () => {
    const ids = play(14, { interest: "space", personal: true });
    expect(new Set(ids).size).toBe(14);
  });

  it("when the pool cannot support 14 distinct nights, repeats are the least recently played, within the child's own set", () => {
    const small = approved.filter((s) => s.kind === "default").slice(0, 3);
    const ids = play(7, { pool: small });
    expect(new Set(ids).size).toBe(3);
    // Each story comes back only after the others have been played (oldest play first).
    expect(ids.slice(0, 3)).toEqual([...new Set(ids.slice(0, 3))]);
    expect(ids[3]).toBe(ids[0]);
  });
});

describe("drafts and approval", () => {
  it("never chooses a draft, even when every approved story has been played", () => {
    const ids = play(40, {});
    expect(ids.includes("synthetic-draft-never-served")).toBe(false);
  });

  it("with nothing approved, refuses to send", () => {
    expect(() => chooseGrownUp({ pool: bank.filter((s) => !s.approved), interest: null, nickname: null, personal: false, played: [], swap: 0, dayIndex: 0 })).toThrow(/approved/);
  });

  it("the real bank is still unapproved, and the chooser refuses it", () => {
    expect(STORIES.every((s) => s.approved === false)).toBe(true);
    expect(() => chooseGrownUp({ interest: null, nickname: null, personal: false, played: [], swap: 0, dayIndex: 0 })).toThrow(/approved/);
  });
});

describe("nickname stays optional", () => {
  it("uses a clean nickname in {hero} for a general story when given, and the generic hero when not", () => {
    const withName = chooseGrownUp({ pool: approved, interest: null, nickname: "Ada", personal: false, played: [], swap: 0, dayIndex: 0 });
    expect(withName.paragraphs.join(" ")).toContain("Ada");
    const without = chooseGrownUp({ pool: approved, interest: null, nickname: null, personal: false, played: [], swap: 0, dayIndex: 0 });
    expect(without.paragraphs.join(" ")).toContain("the explorer");
  });
});
