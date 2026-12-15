"use client";

import { useCallback, useState } from "react";
import { ParentCheck, type CheckOutcome } from "../check/ParentCheck";

type Reader = { title: string; sentences: string[] };
type Story = { title: string; paragraphs: string[]; vocab: { word: string; meaning: string }[]; talkQuestion: string };

export type TestNightProps = {
  pretendChild: string;
  level: number;
  reader: Reader;
  story: Story;
  coaching: { action: string; roles: string };
  emailText: string;
};

const box: React.CSSProperties = { border: "2px solid #161616", background: "#fff", padding: 16, margin: "16px 0" };
const btn: React.CSSProperties = { minHeight: 48, minWidth: 48, padding: "10px 16px", fontSize: 18, fontFamily: "inherit", border: "2px solid #161616", background: "#fff", color: "#161616", cursor: "pointer" };
const h2: React.CSSProperties = { fontSize: 24, margin: "28px 0 8px" };

export function TestOneNight(props: TestNightProps) {
  // All walkthrough state lives in memory only. Reset remounts the check and clears the outcome.
  const [outcome, setOutcome] = useState<CheckOutcome | null>(null);
  const [runKey, setRunKey] = useState(0);

  const handleOutcome = useCallback((o: CheckOutcome | null) => setOutcome(o), []);

  function reset() {
    setOutcome(null);
    setRunKey((k) => k + 1);
  }

  const differs = outcome !== null && outcome.suggestedLevel !== props.level;

  return (
    <div className="stripes" style={{ padding: "24px 0 56px", minHeight: "70vh" }}>
      <div className="container" style={{ maxWidth: 680 }}>
        <style>{`@media print { body * { visibility: hidden; } #print-area, #print-area * { visibility: visible; } #print-area { position: absolute; left: 0; top: 0; width: 100%; } }`}</style>

        <div className="card" style={{ padding: 20 }}>
          <h1 className="script" style={{ fontSize: 40, lineHeight: 1.15, margin: "0 0 12px" }}>
            Test one night
          </h1>
          <div role="note" style={{ border: "2px solid #161616", padding: 12, fontSize: 16, lineHeight: 1.5 }}>
            Private preview for review only. Nothing you do here is saved, sent or charged. The child is pretend. Not live in this preview:
            accounts, payments, personalised stories, private book delivery and email.
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 16 }}>
            <button type="button" style={btn} onClick={reset}>
              Start over (clears this walkthrough)
            </button>
          </div>

          <h2 style={h2}>1. The reading check ({props.pretendChild})</h2>
          <ParentCheck key={runKey} onOutcome={handleOutcome} />

          <h2 style={h2}>2. Starting point</h2>
          {outcome ? (
            <p style={{ fontSize: 18, lineHeight: 1.6 }}>
              {props.pretendChild}&apos;s pretend starting point is <strong>Level {outcome.suggestedLevel}</strong>. This is for this
              walkthrough only. It is not saved and not assigned.
            </p>
          ) : (
            <p style={{ fontSize: 18, lineHeight: 1.6 }}>
              No starting point yet. Finish the check above. A check that is stopped or not finished suggests nothing.
            </p>
          )}

          {!outcome && (
            <div style={box}>
              <p style={{ fontSize: 18, margin: 0 }}>Tonight&apos;s example, story and email appear once the check is finished.</p>
            </div>
          )}

          {outcome && (
            <>
              <h2 style={h2}>3. Tonight&apos;s reader (fixed example)</h2>
              <p style={{ fontSize: 16, lineHeight: 1.5 }}>
                <strong>Original demo fixture, locked to Level {props.level} for everyone.</strong> It is not {props.pretendChild}&apos;s
                assigned level and does not change with the check.
              </p>
              {differs && (
                <p role="note" style={{ fontSize: 16, lineHeight: 1.5, border: "2px solid #161616", padding: 10 }}>
                  The pretend starting point (Level {outcome.suggestedLevel}) is different from this example&apos;s level (Level{" "}
                  {props.level}). The example stays the same.
                </p>
              )}
              <div id="print-area" style={{ maxWidth: 360, margin: "0 auto" }}>
                <div style={{ ...box, fontFamily: "Andika, sans-serif", fontSize: 26, lineHeight: 1.6 }}>
                  <div style={{ fontSize: 14, marginBottom: 8 }}>{props.reader.title}</div>
                  {props.reader.sentences.map((s) => (
                    <p key={s} style={{ margin: "0 0 10px" }}>
                      {s}
                    </p>
                  ))}
                </div>
                <div style={box}>
                  <p style={{ fontSize: 14, margin: "0 0 8px" }}>
                    <strong>{props.story.title}</strong> (demo story, not reviewed)
                  </p>
                  {props.story.paragraphs.map((p) => (
                    <p key={p} style={{ fontSize: 17, lineHeight: 1.6, margin: "0 0 10px" }}>
                      {p}
                    </p>
                  ))}
                  <p style={{ fontSize: 16, margin: "12px 0 4px" }}>
                    <strong>Two words for tonight</strong>
                  </p>
                  <ul style={{ margin: "0 0 10px", paddingLeft: 20, fontSize: 16 }}>
                    {props.story.vocab.map((v) => (
                      <li key={v.word}>
                        <strong>{v.word}</strong>: {v.meaning}
                      </li>
                    ))}
                  </ul>
                  <p style={{ fontSize: 16, margin: 0 }}>
                    <strong>Ask together:</strong> {props.story.talkQuestion}
                  </p>
                </div>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <button type="button" style={btn} onClick={() => window.print()}>
                  Print this sample
                </button>
              </div>

              <h2 style={h2}>4. Say this tonight</h2>
              <div style={box}>
                <p style={{ fontSize: 18, lineHeight: 1.6, margin: "0 0 8px" }}>{props.coaching.action}</p>
                <p style={{ fontSize: 16, lineHeight: 1.5, margin: 0 }}>{props.coaching.roles}</p>
              </div>

              <h2 style={h2}>5. Sample nightly email (static, not sent)</h2>
              <p style={{ fontSize: 15, lineHeight: 1.5 }}>
                Shown with the app&apos;s real email text. Links point to example.invalid and do nothing.
              </p>
              <pre
                style={{ whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.5, border: "2px solid #161616", padding: 12, background: "#fff", overflowX: "auto" }}
              >
                {props.emailText}
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
