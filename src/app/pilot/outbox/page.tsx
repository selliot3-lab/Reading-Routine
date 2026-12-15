import type { Metadata } from "next";
import { notFound } from "next/navigation";
import fs from "node:fs";
import path from "node:path";
import { ownerPreviewParent } from "@/lib/pilot/ownerPreview";
import { ownerOutboxFiles } from "@/lib/pilot/outbox";

// Pilot-only, signed-in pages: never prerendered or cached.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Owner preview", robots: { index: false, follow: false, nocache: true } };

/**
 * Owner-only preview of the test outbox. Lists only files written for the signed-in owner's
 * own address. Everyone else, signed out or not the owner, gets a plain not-found.
 */
export default async function OwnerOutbox() {
  const owner = await ownerPreviewParent();
  if (!owner) notFound();
  const dir = path.join(process.cwd(), ".outbox");
  const names = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const files = ownerOutboxFiles(names, owner.email);
  return (
    <div className="container" style={{ maxWidth: 720, padding: "40px 16px" }}>
      <p className="kicker">Owner pilot · test outbox · not sent to anyone</p>
      <h1 className="script" style={{ fontSize: 40 }}>
        Your test messages
      </h1>
      {files.length === 0 ? (
        <p className="muted">No test messages for this address yet.</p>
      ) : (
        <ul>
          {files.map((f) => (
            <li key={f}>
              <a href={`/api/pilot/outbox/${encodeURIComponent(f)}`}>{f.endsWith(".pdf") ? "Routine PDF (synthetic test)" : "Email (HTML)"}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
