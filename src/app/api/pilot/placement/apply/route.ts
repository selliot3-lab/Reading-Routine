import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { currentParentId } from "@/lib/auth";
import { entitledParentFor } from "@/lib/pilot/accountGate";
import { DEV_SECRET_PREFIX, levelFromPlacementToken, PlacementRequired } from "@/lib/placementToken";

export const runtime = "nodejs";

const Apply = z.object({ childId: z.uuid(), token: z.string().max(800) }).strict();

/**
 * Owner pilot: sets the verified starting level for one child draft. Only the signed level is
 * kept. The token must be complete, bound to this parent and child, and unused.
 */
export async function POST(req: Request) {
  if (!env.PILOT_MODE) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const parent = await entitledParentFor(await currentParentId());
  if (!parent) return NextResponse.json({ error: "Start your free trial before the reading check." }, { status: 403 });
  const parsed = Apply.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "The reading check could not be applied." }, { status: 400 });
  const { childId, token } = parsed.data;
  const secret = env.SESSION_SECRET;
  if (secret.startsWith(DEV_SECRET_PREFIX) && process.env.SITE_STAGING === "0") {
    return NextResponse.json({ error: "The check cannot be completed right now." }, { status: 500 });
  }
  let level: number;
  try {
    level = levelFromPlacementToken(token, secret, Date.now(), { parentId: parent.id, childId });
  } catch (e) {
    if (e instanceof PlacementRequired) return NextResponse.json({ error: "Finish the reading check before continuing." }, { status: 400 });
    throw e;
  }
  // A signed check that the rule ended ("stopped") or that ran to the end ("complete") both set a level.
  const today = new Date().toISOString().slice(0, 10);
  const [updated] = await db
    .update(schema.children)
    .set({ level, levelStartedAt: today, placementVerifiedAt: new Date() })
    .where(and(eq(schema.children.id, childId), eq(schema.children.parentId, parent.id), isNull(schema.children.placementVerifiedAt)))
    .returning({ id: schema.children.id });
  // Already applied, or not this parent's draft: nothing changes.
  if (!updated) return NextResponse.json({ error: "This reading check has already been applied." }, { status: 409 });
  return NextResponse.json({ childId: updated.id, level, status: "verified" });
}
