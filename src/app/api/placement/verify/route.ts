import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { env } from "@/lib/env";
import { verifyEvidence } from "@/lib/placementEvidence";
import { DEV_SECRET_PREFIX, signPlacement } from "@/lib/placementToken";
import { currentParentId } from "@/lib/auth";
import { entitledParentFor } from "@/lib/pilot/accountGate";
import { db, schema } from "@/lib/db";
import { eq, and, isNull } from "drizzle-orm";

export const runtime = "nodejs";

const Body = z.object({
  marks: z.record(z.string(), z.array(z.boolean()).max(5)),
  /** Owner pilot: the child draft this check is for. Required, and bound into the token. */
  childId: z.uuid().optional(),
});

/**
 * Checks the parent-guided evidence on the server. Returns a signed completion only when
 * the rule ended the check. Raw answers are not stored or echoed back.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  let binding: { parentId: string; childId: string } | undefined;
  if (env.PILOT_MODE) {
    // Owner pilot: the reading check is only for a signed-in, entitled parent and one of their own child drafts.
    const parent = await entitledParentFor(await currentParentId());
    const childId = parsed.success ? parsed.data.childId : undefined;
    if (!parent || !childId) return NextResponse.json({ error: "The reading check is not available yet." }, { status: 403 });
    const child = await db.query.children.findFirst({
      where: and(eq(schema.children.id, childId), eq(schema.children.parentId, parent.id), isNull(schema.children.placementVerifiedAt)),
    });
    if (!child) return NextResponse.json({ error: "The reading check is not available yet." }, { status: 403 });
    binding = { parentId: parent.id, childId: child.id };
  }
  const verdict = verifyEvidence(parsed.success ? parsed.data.marks : null);
  if (verdict.status === "incomplete") {
    return NextResponse.json({ status: "incomplete", reason: verdict.reason }, { status: 200 });
  }
  // Refuse to sign with the development default secret outside staging.
  const secret = env.SESSION_SECRET;
  if (secret.startsWith(DEV_SECRET_PREFIX) && process.env.SITE_STAGING === "0") {
    return NextResponse.json({ error: "The check cannot be completed right now." }, { status: 500 });
  }
  const token = signPlacement({ status: verdict.status, level: verdict.suggestedLevel }, secret, Date.now(), binding);
  return NextResponse.json({ status: verdict.status, suggestedLevel: verdict.suggestedLevel, reason: verdict.reason, token });
}
