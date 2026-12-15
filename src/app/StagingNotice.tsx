import type { ReactNode } from "react";

/** A plain notice for pages that are not open yet in the private preview. */
export function StagingNotice({ children }: { children: ReactNode }) {
  return (
    <div className="stripes" style={{ padding: "40px 0", minHeight: "60vh" }}>
      <div className="container" style={{ maxWidth: 640 }}>
        <div className="card" style={{ padding: 24 }}>
          <p style={{ fontSize: 18, lineHeight: 1.55, margin: 0 }}>{children}</p>
        </div>
      </div>
    </div>
  );
}
