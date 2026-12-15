import type { ReactNode } from "react";
import { DraftNotice } from "./DraftNotice";
import { STAGING } from "@/lib/siteMode";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "32px 16px 56px", fontSize: 16, lineHeight: 1.6 }}>
      <h1 className="script" style={{ fontSize: 44, lineHeight: 1.1, margin: "0 0 12px" }}>
        {title}
      </h1>
      <DraftNotice />
      {STAGING && (
        <p role="note" style={{ border: "1px solid #161616", padding: "10px 12px", fontSize: 14 }}>
          Preview review note: statements on this page about where data is stored, and which providers are used, are not confirmed
          for this preview. They do not describe a live service. Legal wording is under review.
        </p>
      )}
      {children}
    </div>
  );
}
