import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";
import { env } from "@/lib/env";
import { currentParentId } from "@/lib/auth";
import { INTERESTS } from "@/lib/content";
import { entitledParentFor } from "@/lib/pilot/accountGate";
import { ProfileForm } from "./ProfileForm";

// Pilot-only, signed-in pages: never prerendered or cached.
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create your child's profile", robots: { index: false, follow: false } };

/**
 * Owner pilot: the child profile form. It is rendered only for a signed-in, entitled parent.
 * A signed-out visitor goes to sign-in; a signed-in parent who is not confirmed goes back to
 * the pending page. Neither sees the form.
 */
export default async function PilotProfile({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  if (!env.PILOT_MODE) notFound();
  const id = await currentParentId();
  if (!id) redirect("/account/login");
  const parent = await entitledParentFor(id);
  if (!parent) redirect("/welcome");
  const kids = await db.query.children.findMany({ where: eq(schema.children.parentId, parent.id) });
  const unfinished = kids.find((k) => !k.placementVerifiedAt);
  if (unfinished) redirect(`/pilot/check?child=${unfinished.id}`);
  // A further sibling is added only from the account page (?new=1), and only below the cap.
  const adding = (await searchParams).new === "1";
  if (kids.length > 0 && (!adding || kids.length >= 6)) redirect("/account");
  return (
    <div className="stripes" style={{ padding: "40px 0", minHeight: "70vh" }}>
      <div className="container" style={{ maxWidth: 680 }}>
        <div className="card">
          <div className="kicker" style={{ textAlign: "center" }}>
            Owner pilot · step 2 of 3
          </div>
          <ProfileForm interests={INTERESTS.map((i) => ({ id: i.id, label: i.label }))} />
        </div>
      </div>
    </div>
  );
}
