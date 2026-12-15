/**
 * Owner pilot: the server decides whether a signed-in parent is entitled. Used by every pilot
 * write (profile, reading check, placement apply). A client flag or a success page never counts.
 * Entitled only when all of these hold for the same parent:
 *   - the parent row exists, with a Stripe subscription;
 *   - the stored status is trialing, active or past_due (the retry window);
 *   - a verified checkout record exists for that exact subscription and parent;
 *   - a trial that is still trialing has not passed its end date.
 */
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { pilotEntitledStatuses } from "@/lib/entitlement";

export type EntitledParent = typeof schema.parents.$inferSelect;

export async function entitledParentFor(parentId: string | null | undefined, now = new Date()): Promise<EntitledParent | null> {
  if (!parentId) return null;
  const parent = await db.query.parents.findFirst({ where: eq(schema.parents.id, parentId) });
  if (!parent || !parent.stripeSubscriptionId) return null;
  if (!(pilotEntitledStatuses(true) as readonly string[]).includes(parent.subscriptionStatus)) return null;
  if (parent.subscriptionStatus === "trialing" && parent.trialEndsAt && parent.trialEndsAt.getTime() < now.getTime()) return null;
  const [check] = await db
    .select()
    .from(schema.pilotSubscriptionChecks)
    .where(and(eq(schema.pilotSubscriptionChecks.subscriptionId, parent.stripeSubscriptionId), eq(schema.pilotSubscriptionChecks.parentId, parent.id)));
  if (!check) return null;
  return parent;
}
