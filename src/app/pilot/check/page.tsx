import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { and, eq, isNull } from "drizzle-orm";
import { env } from "@/lib/env";
import { currentParentId } from "@/lib/auth";
import { entitledParentFor } from "@/lib/pilot/accountGate";
import { PilotCheck } from "./PilotCheck";

// Pilot-only, signed-in pages: never prerendered or cached.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Reading check", robots: { index: false, follow: false } };

/**
 * Owner pilot: the parent-led reading check for the child's profile. Only the signed-in,
 * entitled parent's own unverified child is offered. The server checks again on every save.
 */
export default async function PilotCheckPage({ searchParams }: { searchParams: Promise<{ child?: string }> }) {
  if (!env.PILOT_MODE) notFound();
  const id = await currentParentId();
  if (!id) redirect("/account/login");
  const parent = await entitledParentFor(id);
  if (!parent) redirect("/welcome");
  const wanted = (await searchParams).child;
  const child = await db.query.children.findFirst({
    where: and(
      eq(schema.children.parentId, parent.id),
      isNull(schema.children.placementVerifiedAt),
      // Only this parent's own child; a sibling's id from another family is never offered.
      wanted && /^[0-9a-f-]{36}$/i.test(wanted) ? eq(schema.children.id, wanted) : undefined,
    ),
  });
  if (!child) {
    const any = await db.query.children.findFirst({ where: eq(schema.children.parentId, parent.id) });
    redirect(any ? "/account" : "/pilot/profile");
  }
  return (
    <div className="stripes" style={{ padding: "40px 0", minHeight: "70vh" }}>
      <div className="container" style={{ maxWidth: 680 }}>
        <div className="card" style={{ textAlign: "center" }}>
          <div className="kicker">Owner pilot · step 3 of 3</div>
          <PilotCheck childId={child.id} childName={child.firstName} />
        </div>
      </div>
    </div>
  );
}
