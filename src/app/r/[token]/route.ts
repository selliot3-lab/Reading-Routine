import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { routinePdf } from "@/lib/routine";
import { STAGING } from "@/lib/siteMode";

export const runtime = "nodejs";

/** Opens a routine's PDF from the link in the email. The token is unguessable. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  // Staging: refuse before any database lookup or PDF build.
  if (STAGING) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  const { token } = await params;
  const routine = await db.query.routines.findFirst({ where: eq(schema.routines.token, token) });
  if (!routine || !routine.story) return new Response("This routine could not be found.", { status: 404 });
  const child = await db.query.children.findFirst({ where: eq(schema.children.id, routine.childId) });
  if (!child) return new Response("This routine could not be found.", { status: 404 });
  const format = new URL(req.url).searchParams.get("format") === "screen" ? "screen" : "print";
  const pdf = await routinePdf(routine, child, format);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${child.firstName}-reading-routine-${routine.forDate}${format === "screen" ? "-phone" : ""}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
