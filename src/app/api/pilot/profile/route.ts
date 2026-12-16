import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { currentParentId } from "@/lib/auth";
import { INTERESTS } from "@/lib/content";
import { entitledParentFor } from "@/lib/pilot/accountGate";

export const runtime = "nodejs";

const KNOWN = new Set(INTERESTS.map((i) => i.id));

/**
 * Owner pilot: the child profile is created only for a signed-in, entitled parent. Strict:
 * no free text, answers, favourite things, special people or pets. Interests are curated ids.
 * Age and pronouns are optional: the form does not ask for them, so they are left empty
 * (age null; pronouns take the column's neutral default "they") rather than invented.
 */
const Profile = z
  .object({
    firstName: z.string().trim().min(1).max(40),
    age: z.number().int().min(3).max(12).nullable().optional(),
    pronouns: z.enum(["she", "he", "they"]).optional(),
    interests: z.array(z.string().max(60)).max(20).default([]),
  })
  .strict();

/** Same cap as signup (src/app/api/signup/route.ts). */
const MAX_CHILDREN = 6;

export async function POST(req: Request) {
  if (!env.PILOT_MODE) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const parent = await entitledParentFor(await currentParentId());
  if (!parent) return NextResponse.json({ error: "Start your free trial before adding a child." }, { status: 403 });
  const parsed = Profile.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Some details are missing or invalid." }, { status: 400 });
  const b = parsed.data;
  if (b.interests.some((i) => !KNOWN.has(i))) return NextResponse.json({ error: "Some interests are not recognised." }, { status: 400 });
  // Siblings: each child gets their own profile and reading check. Same cap as signup (6 children).
  const kids = await db.query.children.findMany({ where: eq(schema.children.parentId, parent.id) });
  if (kids.length >= MAX_CHILDREN) return NextResponse.json({ error: `This account already has ${MAX_CHILDREN} children.` }, { status: 409 });
  const unfinished = kids.find((k) => !k.placementVerifiedAt);
  if (unfinished) return NextResponse.json({ error: `Finish ${unfinished.firstName}'s reading check first.`, childId: unfinished.id }, { status: 409 });
  const today = new Date().toISOString().slice(0, 10);
  const [child] = await db
    .insert(schema.children)
    .values({
      parentId: parent.id,
      firstName: b.firstName,
      age: b.age ?? null,
      ...(b.pronouns ? { pronouns: b.pronouns } : {}),
      interests: b.interests,
      favouriteThings: null,
      specialPeople: [],
      pets: [],
      placement: null,
      level: 1,
      levelStartedAt: today,
    })
    .returning({ id: schema.children.id });
  // The child is a draft until the reading check is applied. No book or send is produced for it yet.
  return NextResponse.json({ childId: child.id, status: "draft" });
}
