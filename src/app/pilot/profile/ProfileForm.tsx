"use client";

import { useState } from "react";

/**
 * First name or nickname only, plus interests from the curated list. No age, no favourite
 * things, no people or pets: the pilot collects only what the reading routine needs.
 */
export function ProfileForm(props: { interests: { id: string; label: string }[] }) {
  const [name, setName] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function toggle(id: string) {
    setInterests((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Please add a first name or nickname.");
    setBusy(true);
    try {
      const res = await fetch("/api/pilot/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: name.trim(), interests }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        window.location.href = `/pilot/check?child=${encodeURIComponent(data.childId)}`;
        return;
      }
      if (res.status === 409 && data.childId) {
        window.location.href = `/pilot/check?child=${encodeURIComponent(data.childId)}`;
        return;
      }
      throw new Error(data.error ?? "Something went wrong. Please try again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <h1 className="script" style={{ fontSize: 44, textAlign: "center" }}>
        Who is reading?
      </h1>
      <div className="field">
        <label htmlFor="name">First name or nickname</label>
        <input id="name" type="text" autoComplete="off" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} required />
        <p className="hint">Only what you&apos;re comfortable with. We use this in the routine.</p>
      </div>
      <fieldset style={{ border: "none", padding: 0, margin: "12px 0 16px" }}>
        <legend style={{ fontWeight: 700, marginBottom: 6 }}>What do they enjoy? (optional, pick any)</legend>
        <div className="grid-2" style={{ gap: 4 }}>
          {props.interests.map((i) => (
            <label key={i.id} style={{ fontWeight: 400, display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={interests.includes(i.id)} onChange={() => toggle(i.id)} style={{ width: 20, height: 20 }} />
              {i.label}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save and start the reading check"}
      </button>
    </form>
  );
}
