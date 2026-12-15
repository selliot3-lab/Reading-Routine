import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { ownerPreviewParent } from "@/lib/pilot/ownerPreview";
import { isOwnerOutboxFile } from "@/lib/pilot/outbox";

export const runtime = "nodejs";

/**
 * Owner-only file read from the test outbox. The name must belong to the signed-in owner, and
 * is then checked against the directory listing. Responses are private, uncached and not indexed.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  if (!env.PILOT_MODE) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const owner = await ownerPreviewParent();
  if (!owner) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const { name: raw } = await ctx.params;
  const name = decodeURIComponent(raw);
  if (!isOwnerOutboxFile(name, owner.email)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const dir = path.join(process.cwd(), ".outbox");
  const listed = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  if (!listed.includes(name)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const bytes = fs.readFileSync(path.join(dir, name));
  const isPdf = name.endsWith(".pdf");
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": isPdf ? "application/pdf" : "text/html; charset=utf-8",
      "Content-Disposition": `inline; filename="${name.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      // Email HTML is shown in a sandbox: no scripts, no outside loads.
      ...(isPdf ? {} : { "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:" }),
    },
  });
}
