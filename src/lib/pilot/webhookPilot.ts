/**
 * Owner pilot: Stripe webhook effects, test mode only. Used by the webhook route only when
 * PILOT_MODE=1. Production keeps its own handler.
 *
 * Rules:
 * - Every event ID is claimed once. A replay returns "duplicate" and does nothing.
 * - A failed run releases its claim, so Stripe's retry can apply it.
 * - Checkout is confirmed from Stripe's own record, and a verified checkout is stored before any
 *   entitlement. Subscription events re-read the subscription from Stripe, so event order cannot
 *   grant access on its own.
 * - An event older than one already applied for the same subscription is skipped.
 * - Stripe's status is mapped by statusFrom. past_due keeps entitlement during the retry window.
 */
import type Stripe from "stripe";
import { and, eq, max, ne } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { getStripe, statusFrom } from "@/lib/stripe";
import { createLoginLink } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { welcomeEmail } from "@/lib/emails";
import { billingFromCheckoutSession } from "./billing";
import { authorisedCurrencies } from "./plans";
import { isStale, verifyForEntitlement, type CheckFacts, type ParentFacts, type SubscriptionFacts } from "./subscriptionRules";

export type PilotOutcome = { status: number; body: Record<string, unknown> };
type Applied = { outcome: "applied" | "held" | "stale-skipped" | "recorded" | "ignored" | "duplicate"; reason?: string; status?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SUBSCRIPTION_EVENTS = new Set(["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"]);
const INVOICE_EVENTS = new Set(["invoice.paid", "invoice.payment_failed"]);

const subscriptionOf = (v: unknown): string | null => {
  const s = (v as { subscription?: string | { id: string } | null } | null)?.subscription;
  return typeof s === "string" ? s : (s?.id ?? null);
};

function subscriptionIdFor(event: Stripe.Event): string | null {
  if (event.type.startsWith("customer.subscription.")) return (event.data.object as { id: string }).id;
  if (event.type === "checkout.session.completed" || INVOICE_EVENTS.has(event.type)) return subscriptionOf(event.data.object);
  return null;
}

export async function handlePilotEvent(event: Stripe.Event): Promise<PilotOutcome> {
  const subscriptionId = subscriptionIdFor(event);
  const claimed = await db
    .insert(schema.pilotProcessedEvents)
    .values({ eventId: event.id, eventType: event.type, subscriptionId, eventCreated: event.created })
    .onConflictDoNothing()
    .returning({ eventId: schema.pilotProcessedEvents.eventId });
  if (claimed.length === 0) return { status: 200, body: { received: true, outcome: "duplicate" } };
  try {
    const applied = await apply(event, subscriptionId);
    return { status: 200, body: { received: true, ...applied } };
  } catch (e) {
    // Release the claim so Stripe's retry can apply this event.
    await db.delete(schema.pilotProcessedEvents).where(eq(schema.pilotProcessedEvents.eventId, event.id));
    throw e;
  }
}

async function apply(event: Stripe.Event, subscriptionId: string | null): Promise<Applied> {
  if (event.type === "checkout.session.completed") {
    return confirmCheckout(event.data.object as Stripe.Checkout.Session, event.id, event.created);
  }
  if ((SUBSCRIPTION_EVENTS.has(event.type) || INVOICE_EVENTS.has(event.type)) && subscriptionId) {
    return reconcile(subscriptionId, event.id, event.created);
  }
  if (event.type === "charge.refunded") return { outcome: "recorded" };
  return { outcome: "ignored" };
}

async function findParent(parentId: string | undefined, customer: string | undefined | null) {
  if (parentId && UUID.test(parentId)) {
    return db.query.parents.findFirst({ where: eq(schema.parents.id, parentId) });
  }
  if (customer) return db.query.parents.findFirst({ where: eq(schema.parents.stripeCustomerId, customer) });
  return undefined;
}

const parentFacts = (p: { id: string; stripeCustomerId: string | null; country: string | null }): ParentFacts => ({
  id: p.id,
  stripeCustomerId: p.stripeCustomerId,
  country: p.country,
});

/** Confirms a Checkout Session from Stripe's own record, and stores the check only when everything matches. */
async function confirmCheckout(eventSession: Stripe.Checkout.Session, eventId: string, created: number): Promise<Applied> {
  const stripe = getStripe();
  // Authoritative: re-read the session, never trust the event body alone.
  const session = (await stripe.checkout.sessions.retrieve(eventSession.id)) as unknown as {
    id: string;
    mode: string;
    status: string;
    livemode: boolean;
    customer: string | null;
    subscription: string | null;
    metadata?: { parentId?: string } | null;
    managed_payments?: { enabled?: boolean } | null;
    customer_details?: { address?: { country?: string | null; state?: string | null } | null } | null;
  };
  const parent = await findParent(session.metadata?.parentId, session.customer);
  if (!parent) return { outcome: "held", reason: "no-parent" };
  if (session.mode !== "subscription") return { outcome: "held", reason: "wrong-mode" };
  if (session.livemode) return { outcome: "held", reason: "live-mode" };
  if (session.managed_payments?.enabled !== true) return { outcome: "held", reason: "managed-not-enabled" };
  if (session.status !== "complete") return { outcome: "held", reason: "session-not-complete" };
  if (!parent.stripeCustomerId || session.customer !== parent.stripeCustomerId) return { outcome: "held", reason: "customer-mismatch" };
  if (!session.subscription) return { outcome: "held", reason: "no-subscription" };

  const sub = (await stripe.subscriptions.retrieve(session.subscription)) as unknown as SubscriptionFacts & { currency?: string };
  const item = sub.items.data[0];
  const billing = billingFromCheckoutSession(session as Parameters<typeof billingFromCheckoutSession>[0]);
  const candidate: CheckFacts = {
    subscriptionId: sub.id,
    parentId: parent.id,
    priceId: item?.price.id ?? "",
    currency: item?.price.currency?.toUpperCase() ?? "",
    billingCountry: billing.billingCountry ?? "",
    billingRegion: billing.billingRegion ?? "",
  };
  const verdict = verifyForEntitlement({
    sub,
    parent: parentFacts(parent),
    check: candidate,
    productId: env.STRIPE_PRODUCT_ID || null,
    authorised: authorisedCurrencies(process.env as Record<string, string | undefined>),
  });
  if (!verdict.ok) return { outcome: "held", reason: verdict.reason };

  await db
    .insert(schema.pilotSubscriptionChecks)
    .values({ ...candidate, currency: candidate.currency })
    .onConflictDoUpdate({
      target: schema.pilotSubscriptionChecks.subscriptionId,
      set: { priceId: candidate.priceId, currency: candidate.currency, billingCountry: candidate.billingCountry, billingRegion: candidate.billingRegion, verifiedAt: new Date() },
    });
  return reconcile(sub.id, eventId, created);
}

/** Re-reads the subscription from Stripe and applies it, but only when the checkout is verified. */
async function reconcile(subscriptionId: string, eventId: string, created: number): Promise<Applied> {
  const stripe = getStripe();
  const sub = (await stripe.subscriptions.retrieve(subscriptionId)) as unknown as SubscriptionFacts & {
    trial_end?: number | null;
    currency?: string;
  } & Stripe.Subscription;
  const parent = await findParent(sub.metadata?.parentId, sub.customer as string);
  if (!parent) return { outcome: "held", reason: "no-parent" };

  const [latest] = await db
    .select({ latest: max(schema.pilotProcessedEvents.eventCreated) })
    .from(schema.pilotProcessedEvents)
    .where(and(eq(schema.pilotProcessedEvents.subscriptionId, subscriptionId), ne(schema.pilotProcessedEvents.eventId, eventId)));
  if (isStale(created, latest?.latest ?? null)) return { outcome: "stale-skipped" };

  const [check] = await db.select().from(schema.pilotSubscriptionChecks).where(eq(schema.pilotSubscriptionChecks.subscriptionId, subscriptionId));
  const verdict = verifyForEntitlement({
    sub,
    parent: parentFacts(parent),
    check: check ? { ...check, currency: check.currency } : null,
    productId: env.STRIPE_PRODUCT_ID || null,
    authorised: authorisedCurrencies(process.env as Record<string, string | undefined>),
  });
  // Fail closed: anything unverified is not entitled.
  const status = verdict.ok ? statusFrom(sub as unknown as Stripe.Subscription) : "none";
  const previous = parent.subscriptionStatus;
  await db
    .update(schema.parents)
    .set({
      stripeSubscriptionId: subscriptionId,
      stripeCustomerId: parent.stripeCustomerId ?? (sub.customer as string),
      subscriptionStatus: status,
      trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
    })
    .where(eq(schema.parents.id, parent.id));

  if (verdict.ok && previous === "none" && (status === "trialing" || status === "active")) {
    const kids = await db.query.children.findMany({ where: eq(schema.children.parentId, parent.id) });
    const link = await createLoginLink(parent.id);
    await sendEmail({
      to: parent.email,
      ...welcomeEmail({
        childNames: kids.map((k) => k.firstName),
        deliveryTime: parent.deliveryTime,
        trialEnds: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
        accountLink: link,
      }),
    });
  }
  return verdict.ok ? { outcome: "applied", status } : { outcome: "held", reason: verdict.reason, status };
}
