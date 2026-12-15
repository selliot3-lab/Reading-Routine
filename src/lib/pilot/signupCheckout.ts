/**
 * Owner pilot: the pre-checkout step. Before checkout the server stores only the adult's
 * pending row (contact and billing). It never takes child details or answers here.
 */
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { db, schema } from "@/lib/db";
import { buildManagedCheckoutParams, assertOutgoingParams, assertManagedSession, ManagedRefusal } from "./managedCheckout";
import type { Plan } from "./plans";

export type PreCheckoutInput = {
  email: string;
  firstName: string;
  deliveryTime: string;
  timezone: string;
  country: string;
  consentAt: Date;
};

export async function pilotPreCheckout(
  input: PreCheckoutInput,
  gate: { plan: Plan; priceId: string },
  stripe: Stripe,
  appUrl: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const email = input.email.toLowerCase();
  const existing = await db.query.parents.findFirst({ where: eq(schema.parents.email, email) });
  if (existing && ["trialing", "active", "past_due"].includes(existing.subscriptionStatus)) {
    return { status: 409, body: { error: "You already have an account with this email. Sign in to continue." } };
  }
  const parent = existing
    ? (
        await db
          .update(schema.parents)
          .set({ firstName: input.firstName || null, deliveryTime: input.deliveryTime, timezone: input.timezone, country: input.country, consentAt: input.consentAt })
          .where(eq(schema.parents.id, existing.id))
          .returning()
      )[0]
    : (
        await db
          .insert(schema.parents)
          .values({ email, firstName: input.firstName || null, deliveryTime: input.deliveryTime, timezone: input.timezone, country: input.country, consentAt: input.consentAt })
          .returning()
      )[0];

  // Retry or cancel-and-return are allowed without a child profile. Stripe customer is reused.
  const customerId =
    parent.stripeCustomerId ?? (await stripe.customers.create({ email, metadata: { parentId: parent.id } })).id;
  if (!parent.stripeCustomerId) {
    await db.update(schema.parents).set({ stripeCustomerId: customerId }).where(eq(schema.parents.id, parent.id));
  }

  const params = buildManagedCheckoutParams({ plan: gate.plan, priceId: gate.priceId, customerId, parentId: parent.id, appUrl });
  assertOutgoingParams(params as unknown as Record<string, unknown>, gate.plan);
  const session = await stripe.checkout.sessions.create(params as unknown as Parameters<typeof stripe.checkout.sessions.create>[0]);
  try {
    return { status: 200, body: { redirect: assertManagedSession(session as unknown as Parameters<typeof assertManagedSession>[0], gate.plan).url } };
  } catch (e) {
    if (e instanceof ManagedRefusal) return { status: 500, body: { error: "Checkout could not be started safely. No payment was taken.", reason: e.reason } };
    throw e;
  }
}
