/** Shown on every legal draft. Not for publication until the owner TODOs are complete and reviewed. */
export function DraftNotice() {
  return (
    <p role="note" style={{ border: "2px solid #161616", padding: "10px 12px", fontSize: 15, margin: "0 0 20px", background: "#fffdf8" }}>
      <strong>Preview draft. Not for publication.</strong> Items marked TODO must be completed and reviewed by the owner and a
      qualified professional before any family is charged.
    </p>
  );
}
