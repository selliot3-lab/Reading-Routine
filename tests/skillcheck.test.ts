import { describe, expect, it } from "vitest";
import { provisionalNextStep } from "../src/lib/skillcheck";

const ok = { correct: 9, total: 10 };
const low = { correct: 4, total: 10 };

describe("parent-guided skill check: provisional and never a diagnosis", () => {
  it("always marks the step provisional and not a diagnosis", () => {
    for (const r of [
      { letterSounds: low, blending: low, decodableWords: low, teacherLesson: 3 },
      { letterSounds: ok, blending: ok, decodableWords: ok, teacherLesson: 3 },
    ]) {
      const s = provisionalNextStep(r);
      expect(s.provisional).toBe(true);
      expect(s.notADiagnosis).toBe(true);
    }
  });

  it("weak letter sounds: start from the beginning, no lesson suggested", () => {
    const s = provisionalNextStep({ letterSounds: low, blending: ok, decodableWords: ok, teacherLesson: 5 });
    expect(s.suggestedLesson).toBeNull();
    expect(s.label).toMatch(/from the beginning/);
  });

  it("secure sounds with weak blending: keep the current lesson", () => {
    const s = provisionalNextStep({ letterSounds: ok, blending: low, decodableWords: ok, teacherLesson: 5 });
    expect(s.suggestedLesson).toBe(5);
    expect(s.label).toMatch(/blending/);
  });

  it("secure sounds and blends, weak decodable words: stay on the current lesson", () => {
    const s = provisionalNextStep({ letterSounds: ok, blending: ok, decodableWords: low, teacherLesson: 5 });
    expect(s.suggestedLesson).toBe(5);
  });

  it("all secure: suggests the lesson after the teacher's, for the teacher to confirm", () => {
    expect(provisionalNextStep({ letterSounds: ok, blending: ok, decodableWords: ok, teacherLesson: 5 }).suggestedLesson).toBe(6);
  });

  it("with no teacher lesson, never guesses a lesson", () => {
    expect(provisionalNextStep({ letterSounds: ok, blending: ok, decodableWords: ok, teacherLesson: null }).suggestedLesson).toBeNull();
  });

  it("with nothing tried, asks to retry rather than guessing", () => {
    const s = provisionalNextStep({ letterSounds: { correct: 0, total: 0 }, blending: low, decodableWords: low, teacherLesson: 2 });
    expect(s.suggestedLesson).toBeNull();
    expect(s.guidance).toMatch(/try again/);
  });
});
