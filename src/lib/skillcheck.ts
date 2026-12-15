/**
 * The parent-guided skill check. A short, untimed check the grown-up runs at
 * home with the child, after a teacher's note. It gives a PROVISIONAL next
 * step. It is never a diagnosis, never places a child, and never records audio.
 * The grown-up enters what they observed; nothing is recorded by a microphone.
 */
export type CheckResults = {
  /** Letter sounds the child said correctly, out of those shown. */
  letterSounds: { correct: number; total: number };
  /** Blends (for example "m-a-t" to "mat") the child read correctly, out of those tried. */
  blending: { correct: number; total: number };
  /** Unfamiliar decodable words read correctly, out of those tried. */
  decodableWords: { correct: number; total: number };
  /** The lesson the teacher said the child is working on, if known. Not placed automatically. */
  teacherLesson: number | null;
};

export type ProvisionalStep = {
  /** A short label for the grown-up. */
  label: string;
  /** Lesson to suggest for a teacher to confirm, or null to start from the beginning. */
  suggestedLesson: number | null;
  /** Stop or retry guidance. */
  guidance: string;
  /** Always true: the result is provisional and needs a teacher's confirmation. */
  provisional: true;
  /** Always true: this is not a diagnosis. */
  notADiagnosis: true;
};

const ratio = (c: { correct: number; total: number }) => (c.total === 0 ? null : c.correct / c.total);

/** Thresholds are deliberately simple and conservative. They are for review by the founder. */
export const THRESHOLDS = { letterSounds: 0.8, blending: 0.8, decodableWords: 0.7 };

export function provisionalNextStep(r: CheckResults): ProvisionalStep {
  const sounds = ratio(r.letterSounds);
  const blend = ratio(r.blending);
  const words = ratio(r.decodableWords);
  const base = (label: string, suggestedLesson: number | null, guidance: string): ProvisionalStep => ({
    label,
    suggestedLesson,
    guidance,
    provisional: true,
    notADiagnosis: true,
  });
  const retry = "This is not a score. If the check was tiring, stop and try again on another day. Share the result with the teacher before any change.";
  if (sounds === null) return base("Not enough to suggest a step yet", null, "Try the letter sounds again, a few at a time. " + retry);
  if (sounds < THRESHOLDS.letterSounds) {
    return base("Practise letter sounds from the beginning", null, "Start with the first sounds in the book. " + retry);
  }
  if (blend !== null && blend < THRESHOLDS.blending) {
    return base("Practise blending the sounds you know", r.teacherLesson, "Keep the current lesson and practise blending. " + retry);
  }
  if (words !== null && words < THRESHOLDS.decodableWords) {
    return base("Practise the words in the current lesson", r.teacherLesson, "Keep the current lesson and reread the matched words. " + retry);
  }
  if (words === null) {
    return base("Sounds are secure. Check unfamiliar words with a teacher", r.teacherLesson, "Try a few unfamiliar words to confirm. " + retry);
  }
  return base("Possible next step, for a teacher to confirm", r.teacherLesson === null ? null : r.teacherLesson + 1, "A teacher confirms the placement before any book is chosen. " + retry);
}
