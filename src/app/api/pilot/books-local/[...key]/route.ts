import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { checkLocalBookUrl, readLocalBook } from "@/lib/books/localStore";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" };

/**
 * Owner pilot proof only: serves one book PDF from the private local store, and only for a
 * signed, unexpired link made by the server. Anything else is refused.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ key: string[] }> }) {
  if (!env.PILOT_MODE || env.BOOKS_STORAGE !== "local") return new NextResponse("Not found", { status: 404, headers });
  const { key } = await ctx.params;
  const k = `${key.join("/")}`;
  const url = new URL(req.url);
  const check = checkLocalBookUrl(k, url.searchParams.get("e"), url.searchParams.get("s"));
  if (!check.ok) return new NextResponse("This file link is not valid.", { status: check.reason === "expired" ? 410 : 403, headers });
  const bytes = readLocalBook(k);
  if (!bytes) return new NextResponse("Not found", { status: 404, headers });
  return new NextResponse(new Uint8Array(bytes), { status: 200, headers: { ...headers, "Content-Type": "application/pdf", "Content-Length": String(bytes.length) } });
}
