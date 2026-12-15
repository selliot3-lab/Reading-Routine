import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { checkBookLink } from "@/lib/books/links";
import { booksStorageConfigured, signedBookUrl } from "@/lib/books/storage";
import { bookStorageKey } from "@/lib/books/manifest";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" };

/**
 * Tonight's printed book. The emailed link names the routine and its book and
 * is signed and dated. A valid link redirects to a short-lived signed file
 * URL in private storage. Nothing is public, and nothing is served from here.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const url = new URL(req.url);
  const routine = await db.query.routines.findFirst({ where: eq(schema.routines.token, token) });
  if (!routine || !routine.bookId) return new NextResponse("Not found", { status: 404, headers: noStore });

  const check = checkBookLink({
    routineToken: token,
    bookId: routine.bookId,
    exp: url.searchParams.get("e"),
    sig: url.searchParams.get("s"),
  });
  if (!check.ok) {
    const status = check.reason === "expired" ? 410 : 403;
    return new NextResponse("This link has expired or is not valid. Open tonight's email, or sign in to your account.", {
      status,
      headers: noStore,
    });
  }

  const child = await db.query.children.findFirst({ where: eq(schema.children.id, routine.childId) });
  if (!child || !child.active) return new NextResponse("Not found", { status: 404, headers: noStore });

  if (!booksStorageConfigured()) {
    return new NextResponse("Books are not available yet.", { status: 503, headers: noStore });
  }
  const signed = await signedBookUrl({ key: bookStorageKey(routine.bookId), seconds: Number(env.BOOK_DOWNLOAD_SECONDS) || 300 });
  return NextResponse.redirect(signed, { status: 302, headers: noStore });
}
