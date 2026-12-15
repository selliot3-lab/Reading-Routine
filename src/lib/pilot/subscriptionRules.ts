/**
 * Owner pilot: entitlement rules for a subscription, decided only from a verified checkout
 * record and Stripe's authoritative subscription. Pure, so the rules are tested directly.
 */
import { validatePilotBilling } from "./billing";
import { PLANS, verifyPrice, type Currency, type Plan, type PriceFacts } from "./plans";

export type SubscriptionFacts = {
  id: string;
  livemode: boolean;
  status: string;
  customer: string;
  metadata?: { parentId?: string } | null;
  items: { data: { price: PriceFacts }[] };
};

export type ParentFacts = { id: string; stripeCustomerId: string | null; country: string | null };

export type CheckFacts = {
  subscriptionId: string;
  parentId: string;
  priceId: string;
  currency: string;
  billingCountry: string;
  billingRegion: string;
};

export type Verdict = { ok: true; plan: Plan } | { ok: false; reason: string };

/** Verifies a subscription against the parent and the confirmed checkout. Fails closed on any mismatch. */
export function verifyForEntitlement(opts: {
  sub: SubscriptionFacts;
  parent: ParentFacts;
  check: CheckFacts | null;
  productId: string | null;
  authorised: readonly Currency[];
}): Verdict {
  const { sub, parent, check } = opts;
  if (sub.livemode) return { ok: false, reason: "live-mode" };
  if (!parent.stripeCustomerId || sub.customer !== parent.stripeCustomerId) return { ok: false, reason: "customer-mismatch" };
  if (sub.metadata?.parentId !== parent.id) return { ok: false, reason: "parent-mismatch" };
  if (!check) return { ok: false, reason: "not-confirmed" };
  if (check.subscriptionId !== sub.id || check.parentId !== parent.id) return { ok: false, reason: "check-mismatch" };
  if (sub.items.data.length !== 1) return { ok: false, reason: "item-count" };
  const price = sub.items.data[0].price;
  if (price.id !== check.priceId) return { ok: false, reason: "price-changed" };
  if (!(opts.authorised as readonly string[]).includes(check.currency)) return { ok: false, reason: "currency-not-authorised" };

  const plan = Object.values(PLANS).find((p) => p.currency === check.currency && p.interval === price.recurring?.interval);
  if (!plan) return { ok: false, reason: "unknown-plan" };
  const drift = verifyPrice(price, plan, opts.productId);
  if (!drift.ok) return { ok: false, reason: `price-drift: ${drift.reason}` };

  const billing = validatePilotBilling({ signupCountry: parent.country, billingCountry: check.billingCountry, billingRegion: check.billingRegion });
  if (!billing.ok) return { ok: false, reason: `billing: ${billing.reason}` };
  return { ok: true, plan };
}

/** An event older than one we already applied for the same subscription is stale: skip it. */
export function isStale(eventCreated: number, latestApplied: number | null): boolean {
  return latestApplied !== null && eventCreated < latestApplied;
}
