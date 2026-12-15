import type { ReactNode } from "react";
import { DraftNotice } from "./DraftNotice";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "32px 16px 56px", fontSize: 16, lineHeight: 1.6 }}>
      <h1 className="script" style={{ fontSize: 44, lineHeight: 1.1, margin: "0 0 12px" }}>
        {title}
      </h1>
      <DraftNotice />
      {children}
    </div>
  );
}
