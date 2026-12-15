import { PLACEMENT_CHECKPOINTS, placeFromResults } from "./curriculum";
import { WORDS_PER_CHECKPOINT, stoppedEarly, type Marks } from "./parentCheck";

/**
 * Server-side check of the parent-guided evidence. The only way to get a starting point
 * is a check that the rule itself ended: either every checkpoint was completed, or a
 * checkpoint got its second miss (and the check stopped there). A blank check, a check
 * abandoned part way, or a parent's "stop for today" is incomplete and cannot place anyone.
 */
export type Verdict =
  | { status: "incomplete"; reason: string }
  | { status: "stopped" | "complete"; suggestedLevel: number; reason: string };

export const INCOMPLETE_REASON =
  "The reading check is not finished yet. Nothing has been placed. Finish the check, or come back to it any time before the routine starts.";

export function verifyEvidence(input: unknown): Verdict {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { status: "incomplete", reason: INCOMPLETE_REASON };
  const marks = input as Record<string, unknown>;
  const allowed = new Set(PLACEMENT_CHECKPOINTS.map(String));
  for (const key of Object.keys(marks)) {
    const v = marks[key];
    if (!allowed.has(key) || !Array.isArray(v) || v.length < 1 || v.length > WORDS_PER_CHECKPOINT || !v.every((x) => typeof x === "boolean")) {
      return { status: "incomplete", reason: INCOMPLETE_REASON };
    }
  }
  const clean: Marks = {};
  for (const cp of PLACEMENT_CHECKPOINTS) {
    const m = marks[String(cp)] as boolean[] | undefined;
    if (!m) {
      // Nothing recorded for this checkpoint: the check is not finished.
      return { status: "incomplete", reason: INCOMPLETE_REASON };
    }
    clean[cp] = m;
    if (stoppedEarly(m)) {
      // The rule ends the check on the second miss, and that must be the last word read.
      const misses = m.map((ok, i) => (!ok ? i : -1)).filter((i) => i >= 0);
      if (misses[1] !== m.length - 1) return { status: "incomplete", reason: INCOMPLETE_REASON };
      // No later checkpoint may have been recorded after a stop.
      const later = PLACEMENT_CHECKPOINTS.slice(PLACEMENT_CHECKPOINTS.indexOf(cp) + 1).some((c) => marks[String(c)] !== undefined);
      if (later) return { status: "incomplete", reason: INCOMPLETE_REASON };
      return { status: "stopped", suggestedLevel: placeFromResults(clean), reason: stopReason(placeFromResults(clean), cp) };
    }
    if (m.length !== WORDS_PER_CHECKPOINT) return { status: "incomplete", reason: INCOMPLETE_REASON };
  }
  return { status: "complete", suggestedLevel: placeFromResults(clean), reason: completeReason(placeFromResults(clean)) };
}

/** Plain reason shown to the parent. It names the level the child last secured, not a score. */
export function stopReason(suggestedLevel: number, failedCheckpoint: number): string {
  return `Two words were not yet secure at Level ${failedCheckpoint}, so we suggest Level ${suggestedLevel}, the last level your child read well. A teacher confirms the starting point.`;
}

export function completeReason(suggestedLevel: number): string {
  return `Every checkpoint was read well, so we suggest Level ${suggestedLevel}. A teacher confirms the starting point before any book is chosen.`;
}
