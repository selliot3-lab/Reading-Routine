import type { Metadata } from "next";
import { ParentCheck } from "./ParentCheck";

export const metadata: Metadata = {
  title: "A short check together — The Reading Routine",
  robots: { index: false, follow: false },
};

export default function CheckPage() {
  return (
    <div className="stripes" style={{ padding: "32px 0 56px", minHeight: "70vh" }}>
      <div className="container" style={{ maxWidth: 640 }}>
        <div className="card" style={{ padding: 24 }}>
          <ParentCheck />
        </div>
      </div>
    </div>
  );
}
