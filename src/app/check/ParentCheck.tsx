"use client";

import { useEffect, useRef, useState } from "react";
import { WORDS_PER_CHECKPOINT, checkState, type Marks } from "@/lib/parentCheck";
import { placementWords } from "@/lib/curriculum";

type Stage = "intro" | "check" | "result" | "incomplete";

/** A finished check (rule-complete or rule-stopped). An unfinished check reports null. */
export type CheckOutcome = { kind: "complete" | "stopped"; suggestedLevel: number };

const btn: React.CSSProperties = { minHeight: 48, minWidth: 48, padding: "10px 16px", fontSize: 18, fontFamily: "inherit", border: "2px solid #161616", background: "#fff", color: "#161616", cursor: "pointer" };
const primary: React.CSSProperties = { ...btn, background: "#161616", color: "#fff" };
const pressed: React.CSSProperties = { ...btn, background: "#161616", color: "#fff" };

export function ParentCheck({ onOutcome }: { onOutcome?: (outcome: CheckOutcome | null) => void } = {}) {
  const [stage, setStage] = useState<Stage>("intro");
  const [marks, setMarks] = useState<Marks>({});
  const [help, setHelp] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Move focus to the new step's heading so screen readers and keyboards land in the right place.
  useEffect(() => {
    headingRef.current?.focus();
  }, [stage]);

  const state = checkState(marks);
  const current = state.kind === "next" ? state.level : null;
  const words = current ? placementWords(current) : [];
  const currentMarks: boolean[] = current ? marks[current] ?? [] : [];

  // Report a finished check to the parent page. An unfinished check reports nothing.
  const finished = stage === "result" && state.kind !== "next";
  const outcomeKind = state.kind !== "next" ? state.kind : null;
  const outcomeLevel = state.kind !== "next" ? state.suggestedLevel : 0;
  useEffect(() => {
    if (!onOutcome) return;
    onOutcome(finished && outcomeKind ? { kind: outcomeKind, suggestedLevel: outcomeLevel } : null);
  }, [finished, outcomeKind, outcomeLevel, onOutcome]);

  function mark(i: number, ok: boolean) {
    if (!current) return;
    const next = [...currentMarks];
    next[i] = ok;
    const updated = { ...marks, [current]: next };
    setMarks(updated);
    const s = checkState(updated);
    if (s.kind !== "next") setStage("result");
  }

  function undo() {
    if (!current || currentMarks.length === 0) return;
    setMarks({ ...marks, [current]: currentMarks.slice(0, -1) });
  }

  function restart() {
    setMarks({});
    setHelp(false);
    setStage("intro");
  }

  // "Stop for today" before the check is finished: nothing is suggested, nothing is saved.
  function stopEarly() {
    setStage("incomplete");
  }

  if (stage === "intro") {
    return (
      <section aria-labelledby="check-title">
        <h1 id="check-title" tabIndex={-1} ref={headingRef} className="script" style={{ fontSize: 40, lineHeight: 1.15, margin: "0 0 16px" }}>
          A short check together
        </h1>
        <ul style={{ fontSize: 18, lineHeight: 1.6, paddingLeft: 22 }}>
          <li>About 10 minutes, at home, with your child.</li>
          <li>Your child reads each word aloud. You tap whether they got it.</li>
          <li>No names, no recording, no timer, and no need to hurry.</li>
          <li>You can stop at any time. It is not a test score.</li>
          <li>Nothing is assigned here. The check only suggests a starting point.</li>
        </ul>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 24 }}>
          <button type="button" style={primary} onClick={() => setStage("check")}>
            Start the check
          </button>
        </div>
      </section>
    );
  }

  if (stage === "incomplete") {
    return (
      <section aria-labelledby="result-title">
        <h1 id="result-title" tabIndex={-1} ref={headingRef} className="script" style={{ fontSize: 40, lineHeight: 1.15, margin: "0 0 16px" }}>
          Stopped for today
        </h1>
        <p style={{ fontSize: 18, lineHeight: 1.6 }}>
          Nothing was saved. A check that is not finished does not suggest a starting point. You can check again on another day.
        </p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 24 }}>
          <button type="button" style={btn} onClick={restart}>
            Check again on another day
          </button>
        </div>
      </section>
    );
  }

  if (stage === "result" && state.kind !== "next") {
    const stopped = state.kind === "stopped";
    return (
      <section aria-labelledby="result-title">
        <h1 id="result-title" tabIndex={-1} ref={headingRef} className="script" style={{ fontSize: 40, lineHeight: 1.15, margin: "0 0 16px" }}>
          {stopped ? "Stopped for today" : "Thank you for checking together"}
        </h1>
        <p style={{ fontSize: 18, lineHeight: 1.6 }}>{state.guidance}</p>
        <p style={{ fontSize: 18, lineHeight: 1.6 }}>
          Suggested starting point: <strong>Level {state.suggestedLevel}</strong>.
        </p>
        <h2 style={{ fontSize: 22, marginTop: 24 }}>Practise together (not saved)</h2>
        <p style={{ fontSize: 18 }}>
          {placementWords(state.suggestedLevel).map((w) => (
            <span key={w} style={{ display: "inline-block", margin: "4px 10px 4px 0", fontSize: 22 }}>
              {w}
            </span>
          ))}
        </p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 24 }}>
          <button type="button" style={btn} onClick={restart}>
            Check again on another day
          </button>
        </div>
      </section>
    );
  }

  // stage === "check"
  const done = currentMarks.length;
  return (
    <section aria-labelledby="check-title">
      <h1 id="check-title" tabIndex={-1} ref={headingRef} className="script" style={{ fontSize: 36, lineHeight: 1.15, margin: "0 0 8px" }}>
        Level {current}
      </h1>
      <p style={{ fontSize: 18, lineHeight: 1.6, margin: "0 0 12px" }}>
        Ask your child to read each word aloud. Tap <strong>Got it</strong> or <strong>Not yet</strong>. Not yet is always fine.
      </p>
      <p aria-live="polite" style={{ fontSize: 16, margin: "0 0 12px" }}>
        Word {Math.min(done + 1, WORDS_PER_CHECKPOINT)} of {WORDS_PER_CHECKPOINT}
      </p>
      <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {words.map((w, i) => {
          const answer = currentMarks[i];
          const isCurrent = i === done;
          return (
            <li key={w} style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 0", borderBottom: "1px solid #161616" }}>
              <span style={{ fontSize: 28, minWidth: 140, fontFamily: "Andika, sans-serif" }}>{w}</span>
              <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" aria-pressed={answer === true} aria-label={`${w}: got it`} disabled={!isCurrent} style={answer === true ? pressed : btn} onClick={() => mark(i, true)}>
                  Got it
                </button>
                <button type="button" aria-pressed={answer === false} aria-label={`${w}: not yet`} disabled={!isCurrent} style={answer === false ? pressed : btn} onClick={() => mark(i, false)}>
                  Not yet
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      {help && (
        <div role="note" style={{ border: "2px solid #161616", padding: 14, margin: "16px 0", fontSize: 17, lineHeight: 1.6 }}>
          Say the word together, sound by sound, then ask your child to try alone. If they are stuck, read it for them and tap Not yet. Stopping early is fine.
        </div>
      )}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 20 }}>
        <button type="button" style={btn} onClick={undo} disabled={done === 0}>
          Undo last answer
        </button>
        <button type="button" style={btn} onClick={() => setHelp((h) => !h)} aria-expanded={help}>
          I need help with this
        </button>
        <button type="button" style={btn} onClick={stopEarly}>
          Stop for today
        </button>
        <button type="button" style={btn} onClick={restart}>
          Check again on another day
        </button>
      </div>
    </section>
  );
}
