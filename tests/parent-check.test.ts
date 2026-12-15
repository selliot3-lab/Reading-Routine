import { describe, expect, it } from "vitest";
import { checkState, stoppedEarly } from "../src/lib/parentCheck";
import { placeFromResults, placementWords } from "../src/lib/curriculum";

const all = [true, true, true, true, true];

describe("parent-guided check: uses the existing placement rule", () => {
  it("asks for the first checkpoint's words before anything else", () => {
    const s = checkState({});
    expect(s.kind).toBe("next");
    if (s.kind === "next") {
      expect(s.level).toBe(1);
      expect(s.words).toEqual(placementWords(1));
    }
  });

  it("stops after two misses (in a row or not), and suggests the checkpoint before", () => {
    const s = checkState({ 1: all, 6: [true, false, true, false, true] });
    expect(s.kind).toBe("stopped");
    if (s.kind === "stopped") expect(s.suggestedLevel).toBe(1);
    expect(s.kind === "stopped" && s.suggestedLevel).toBe(placeFromResults({ 1: all, 6: [true, false, true, false, true] }));
  });

  it("one miss is not a stop: the child moves on to the next checkpoint", () => {
    const s = checkState({ 1: [true, false, true, true, true] });
    expect(s.kind).toBe("next");
    if (s.kind === "next") expect(s.level).toBe(6);
  });

  it("stops on the second miss even before the checkpoint's five words are read", () => {
    const s = checkState({ 1: [false, false] });
    expect(s.kind).toBe("stopped");
    if (s.kind === "stopped") expect(s.suggestedLevel).toBe(1);
  });

  it("a partly marked checkpoint keeps asking, until two misses", () => {
    expect(stoppedEarly([true, false])).toBe(false);
    expect(stoppedEarly([false, true, false])).toBe(true);
  });

  it("passing every checkpoint is a provisional suggestion only, never an assignment", () => {
    const marks = Object.fromEntries(PLACEMENT_CHECKPOINTS_FOR_TEST().map((l) => [l, all]));
    const s = checkState(marks);
    expect(s.kind).toBe("complete");
    if (s.kind === "complete") {
      expect(s.suggestedLevel).toBe(36);
      expect(s.guidance).toMatch(/suggested starting point/);
      expect(s.guidance).not.toMatch(/teacher/i);
    }
  });
});

function PLACEMENT_CHECKPOINTS_FOR_TEST() {
  return [1, 6, 12, 18, 24, 30, 36];
}
