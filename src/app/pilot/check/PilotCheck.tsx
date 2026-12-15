"use client";

import { useEffect, useState } from "react";
import { checkState, type Marks } from "@/lib/parentCheck";

/**
 * Owner pilot reading check. The parent runs it with the child, word by word, using the shared
 * rule. The marks go to the server with this child's ID. The server returns a signed completion,
 * and only that completion, applied to this child, sets a level and opens the routine.
 */
export function PilotCheck(props: { childId: string; childName: string }) {
  const [started, setStarted] = useState(false);
  const [marks, setMarks] = useState<Marks>({});
  const [done, setDone] = useState<{ level: number; token: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const name = props.childName || "your child";

  if (done) return <Applying childId={props.childId} name={name} token={done.token} level={done.level} onError={(m) => setNote(m)} />;

  if (!started) {
    return (
      <div>
        <h1 className="script" style={{ fontSize: 40 }}>
          A quick reading check
        </h1>
        <p>This takes about 5 minutes and suggests where {name} could start. You do it together, at home.</p>
        <ol style={{ textAlign: "left" }}>
          <li>Sit side by side so {name} can see the screen.</li>
          <li>Ask {name} to read each word out loud.</li>
          <li>
            Tap <strong>Got it</strong> if they read it correctly, or <strong>Not yet</strong> if not. Please don&apos;t help or give hints.
          </li>
          <li>It stops on its own when it has found the right level.</li>
        </ol>
        {note && <p role="status" className="muted small">{note}</p>}
        <button className="btn" onClick={() => setStarted(true)}>
          Start the check
        </button>
      </div>
    );
  }

  const state = checkState(marks);
  if (state.kind !== "next") {
    return <Verifying marks={marks} childId={props.childId} onDone={(r) => setDone(r)} onError={(m) => setNote(m)} />;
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
    <div>
      <p className="kicker">word {shown}</p>
      <p className="muted small">Ask {name} to read this word:</p>
      <div
        aria-live="polite"
        style={{ fontFamily: "var(--reader)", fontSize: "clamp(56px, 16vw, 104px)", lineHeight: 1.1, border: "1.5px solid var(--ink)", background: "#fffdf8", padding: "40px 12px", margin: "12px 0 24px" }}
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
      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginTop: 24 }}>
        <button className="btn btn-ghost" disabled={these.length === 0} onClick={() => setMarks({ ...marks, [cur]: these.slice(0, -1) })}>
          Undo last answer
        </button>
        <button
          className="btn btn-ghost"
          onClick={() => {
            // Nothing is saved when the check is stopped early. The child is not placed.
            setMarks({});
            setStarted(false);
            setNote("Stopped for today. Nothing has been saved, and nothing will be sent until the check is finished.");
          }}
        >
          Stop for today
        </button>
      </div>
    </div>
  );
}

function Verifying(props: { marks: Marks; childId: string; onDone: (r: { level: number; token: string }) => void; onError: (m: string) => void }) {
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailure(null);
    fetch("/api/placement/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ marks: props.marks, childId: props.childId }),
    })
      .then((r) => r.json())
      .then((d: { status?: string; token?: string; suggestedLevel?: number; reason?: string; error?: string }) => {
        if (cancelled) return;
        if (d.status === "incomplete" || !d.token || !d.suggestedLevel) {
          props.onError(d.reason ?? d.error ?? "The check is not finished yet. Nothing has been placed.");
          return;
        }
        props.onDone({ level: d.suggestedLevel, token: d.token });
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
      <div role="alert">
        <p>{failure}</p>
        <button className="btn" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
      </div>
    );
  }
  return <p role="status">Checking the answers…</p>;
}

function Applying(props: { childId: string; name: string; token: string; level: number; onError: (m: string) => void }) {
  const [result, setResult] = useState<"saving" | "saved" | "failed">("saving");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/pilot/placement/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ childId: props.childId, token: props.token }),
    })
      .then((r) => {
        if (cancelled) return;
        if (r.ok) setResult("saved");
        else {
          setResult("failed");
          props.onError("That check could not be saved. Nothing has been sent.");
        }
      })
      .catch(() => {
        if (!cancelled) setResult("failed");
      });
    return () => {
      cancelled = true;
    };
    // Runs once for this token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (result === "saving") return <p role="status">Saving {props.name}&apos;s starting point…</p>;
  if (result === "failed") return <p role="alert">That check could not be saved. Nothing has been sent. Please try the check again.</p>;
  return (
    <div>
      <h1 className="script" style={{ fontSize: 40 }}>
        Thank you for checking together
      </h1>
      <p>
        {props.name} could start at <strong>Level {props.level}</strong>. Tonight&apos;s routine will arrive at the time you chose.
      </p>
      <a className="btn" href="/account">
        Go to your account
      </a>
    </div>
  );
}
