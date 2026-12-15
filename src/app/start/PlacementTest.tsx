"use client";

import { useEffect, useState } from "react";
import { checkState, type Marks } from "@/lib/parentCheck";

/**
 * Parent-led reading check, placed in onboarding BEFORE any level is shown or saved.
 * The child reads each word aloud; the parent taps Got it or Not yet. The rule (from the
 * shared parent-check logic) ends the check after two misses. The marks are sent to the
 * server, which returns a signed completion. Only that completion sets a level.
 */
type Result = { token: string; level: number; reason: string };

export function PlacementTest(props: {
  childName: string;
  done: number | null;
  doneReason?: string | null;
  onDone: (result: Result) => void;
  onRedo: () => void;
  onNext: () => void;
  onAddSibling: () => void;
  onBack: () => void;
}) {
  const [started, setStarted] = useState(false);
  const [marks, setMarks] = useState<Marks>({});
  const [note, setNote] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const name = props.childName || "your child";

  if (props.done) {
    return (
      <div style={{ textAlign: "center" }}>
        <h1 className="script" style={{ fontSize: 44 }}>
          Thank you for checking together
        </h1>
        <p style={{ fontSize: 20 }}>
          {name} will start at <strong>Level {props.done}</strong>, for a teacher to confirm.
        </p>
        {props.doneReason && <p style={{ fontSize: 18, textAlign: "left" }}>{props.doneReason}</p>}
        <p className="muted">If it feels too easy or too hard, you can tap that after reading and we&apos;ll adjust.</p>
        <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginTop: 24 }}>
          <button className="btn" onClick={props.onNext}>
            Next: delivery time
          </button>
          <button className="btn btn-ghost" onClick={props.onAddSibling}>
            + Add a brother or sister ($8/month)
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => {
              setMarks({});
              setStarted(false);
              props.onRedo();
            }}
          >
            Check again
          </button>
        </div>
      </div>
    );
  }

  if (!started) {
    return (
      <div>
        <h1 className="script" style={{ fontSize: 40, textAlign: "center" }}>
          A quick reading check
        </h1>
        <p>This takes about 5 minutes and suggests where {name} could start. A teacher confirms it.</p>
        <ol>
          <li>Sit side by side so {name} can see the screen.</li>
          <li>We&apos;ll show one word at a time. Ask {name} to read it out loud.</li>
          <li>
            Tap <strong>Got it</strong> if they read it correctly, or <strong>Not yet</strong> if not. Please don&apos;t help or give hints.
          </li>
          <li>It stops on its own when it has found the right level. You can also stop for today.</li>
        </ol>
        {note && (
          <p role="status" className="muted small">
            {note}
          </p>
        )}
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 20 }}>
          <button className="btn btn-ghost" onClick={props.onBack}>
            Back
          </button>
          <button className="btn" onClick={() => setStarted(true)}>
            Start the check
          </button>
        </div>
      </div>
    );
  }

  const state = checkState(marks);
  if (state.kind !== "next") {
    // The rule has ended the check. Ask the server for the signed completion.
    return <Verifying marks={marks} onDone={props.onDone} onError={(m) => setNote(m)} />;
  }

  const cur = state.level;
  const words = state.words;
  const these = marks[cur] ?? [];
  const word = words[these.length];
  const shown = Object.values(marks).flat().length + 1;

  function mark(ok: boolean) {
    setMarks({ ...marks, [cur]: [...these, ok] });
  }

  return (
    <div style={{ textAlign: "center" }}>
      <p className="kicker">word {shown}</p>
      <p className="muted small">Ask {name} to read this word:</p>
      <div
        aria-live="polite"
        style={{
          fontFamily: "var(--reader)",
          fontSize: "clamp(56px, 16vw, 104px)",
          lineHeight: 1.1,
          border: "1.5px solid var(--ink)",
          background: "#fffdf8",
          padding: "40px 12px",
          margin: "12px 0 24px",
        }}
      >
        {word}
      </div>
      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
        <button className="btn btn-ghost" style={{ minWidth: 140 }} onClick={() => mark(false)}>
          Not yet
        </button>
        <button className="btn" style={{ minWidth: 140 }} onClick={() => mark(true)}>
          Got it
        </button>
      </div>
      {help && (
        <p role="note" className="muted small" style={{ marginTop: 16 }}>
          Say the word together, sound by sound, then ask {name} to try alone. If they are stuck, read it for them and tap Not yet. Stopping early is fine.
        </p>
      )}
      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginTop: 24 }}>
        <button className="btn btn-ghost" onClick={() => setHelp((h) => !h)} aria-expanded={help}>
          I need help with this
        </button>
        <button
          className="btn btn-ghost"
          disabled={these.length === 0}
          onClick={() => setMarks({ ...marks, [cur]: these.slice(0, -1) })}
        >
          Undo last answer
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => {
            setMarks({});
            setStarted(false);
            setNote("Stopped for today. Nothing has been saved. Finish the check before the routine starts.");
          }}
        >
          Stop for today
        </button>
      </div>
    </div>
  );
}

function Verifying(props: { marks: Marks; onDone: (r: Result) => void; onError: (m: string) => void }) {
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailure(null);
    fetch("/api/placement/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ marks: props.marks }) })
      .then((r) => r.json())
      .then((d: { status?: string; token?: string; suggestedLevel?: number; reason?: string; error?: string }) => {
        if (cancelled) return;
        if (d.status === "incomplete" || !d.token || !d.suggestedLevel) {
          props.onError(d.reason ?? d.error ?? "The check is not finished yet. Nothing has been placed.");
          return;
        }
        props.onDone({ token: d.token, level: d.suggestedLevel, reason: d.reason ?? "" });
      })
      .catch(() => {
        if (!cancelled) setFailure("We could not save the check just now. Nothing has been placed.");
      });
    return () => {
      cancelled = true;
    };
    // The marks are fixed once the rule has ended the check; `attempt` re-runs it on retry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (failure) {
    return (
      <div role="alert" style={{ textAlign: "center" }}>
        <p>{failure}</p>
        <button className="btn" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
      </div>
    );
  }
  return <p role="status">Checking the answers…</p>;
}
