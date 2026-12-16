import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { checkBookLink } from "@/lib/books/links";
import { booksStorageConfigured, signedBookUrl } from "@/lib/books/storage";
import { bookStorageKey } from "@/lib/books/manifest";
import { phoneReaderHtml, type PhonePage } from "@/lib/books/phone";
import { currentParentId } from "@/lib/auth";
import { entitledParentFor } from "@/lib/pilot/accountGate";
import { isEntitled } from "@/lib/entitlement";
import { bookAccessAllowed } from "@/lib/books/access";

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

  // Every mode: the emailed link alone is not enough. The signed-in parent must own this child and still be entitled
  // (not cancelled, not paused). Pilot adds its signed subscription check.
  const pid = await currentParentId();
  const owner = await db.query.parents.findFirst({ where: eq(schema.parents.id, child.parentId) });
  const entitled = env.PILOT_MODE
    ? Boolean(await entitledParentFor(pid))
    : Boolean(owner && isEntitled(owner.subscriptionStatus, owner.paused));
  if (!bookAccessAllowed({ sessionParentId: pid, childParentId: child.parentId, entitled })) {
    return new NextResponse("Sign in to your account to open tonight's book.", { status: 403, headers: noStore });
  }

  if (!booksStorageConfigured()) {
    return new NextResponse("Books are not available yet.", { status: 503, headers: noStore });
  }

  // "Read on my phone": the same signed, assigned book, shown as upright pages. Same authorisation as the download.
  if (url.searchParams.get("view") === "phone") {
    const book = await db.query.bookFiles.findFirst({ where: eq(schema.bookFiles.bookId, routine.bookId) });
    if (!book) return new NextResponse("Not found", { status: 404, headers: noStore });
    // The PDF button reuses this same signed link, so it always fetches a fresh download.
    const pdfUrl = new URL(url);
    pdfUrl.searchParams.delete("view");
    const seconds = Number(env.BOOK_DOWNLOAD_SECONDS) || 300;
    const pages: PhonePage[] | null =
      book.screenVerified && book.screenPages && book.screenPages.length > 0
        ? await Promise.all(
            book.screenPages.map(async (p) => ({
              label: p.label,
              role: p.role,
              alt: p.alt,
              text: p.text,
              url: await signedBookUrl({ key: p.key, seconds }),
            })),
          )
        : null;
    const html = phoneReaderHtml({ title: book.title, pages, pdfUrl: pdfUrl.pathname + pdfUrl.search });
    return new NextResponse(html, { status: 200, headers: { ...noStore, "Content-Type": "text/html; charset=utf-8" } });
  }
  const signed = await signedBookUrl({ key: bookStorageKey(routine.bookId), seconds: Number(env.BOOK_DOWNLOAD_SECONDS) || 300 });
  return NextResponse.redirect(signed, { status: 302, headers: noStore });
}
