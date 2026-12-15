/**
 * Managed Payments Checkout for the owner pilot. Pure: builds the request and checks
 * the response. Transport (Stripe or a mock) is supplied by the caller.
 *
 * Pinned contract (docs.stripe.com/payments/managed-payments/update-checkout):
 * - managed_payments[enabled]=true on every hosted Checkout Session.
 * - automatic_tax and adaptive_pricing are omitted, because Managed controls them.
 * - No standard-mode fallback: a session that is not Managed is refused.
 * - The Price is chosen by ID on the server. No currency parameter is sent.
 */
import { TRIAL_DAYS, type Plan } from "./plans";

export class ManagedRefusal extends Error {
  constructor(public reason: string) {
    super(`Managed Checkout refused: ${reason}`);
  }
}

export type ManagedCheckoutParams = {
  mode: "subscription";
  customer: string;
  line_items: { price: string; quantity: 1 }[];
  managed_payments: { enabled: true };
  subscription_data: { trial_period_days: number; metadata: { parentId: string } };
  metadata: { parentId: string };
  billing_address_collection: "required";
  success_url: string;
  cancel_url: string;
};

/** Builds the outgoing request for one plan Price. Refuses anything outside the pinned contract. */
export function buildManagedCheckoutParams(input: {
  plan: Plan;
  priceId: string;
  customerId: string;
  parentId: string;
  appUrl: string;
}): ManagedCheckoutParams {
  if (!input.priceId.startsWith("price_")) throw new ManagedRefusal("price-id-malformed");
  if (!input.customerId.startsWith("cus_")) throw new ManagedRefusal("customer-id-malformed");
  const base = input.appUrl.replace(/\/$/, "");
  return {
    mode: "subscription",
    customer: input.customerId,
    line_items: [{ price: input.priceId, quantity: 1 }],
    managed_payments: { enabled: true },
    subscription_data: { trial_period_days: TRIAL_DAYS, metadata: { parentId: input.parentId } },
    metadata: { parentId: input.parentId },
    billing_address_collection: "required",
    success_url: `${base}/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/start`,
  };
}

/** Confirms our own outgoing params keep the contract: Managed on, no conflicting flags, correct trial. */
export function assertOutgoingParams(params: Record<string, unknown>, plan: Plan): void {
  if (params.mode !== "subscription") throw new ManagedRefusal("wrong-mode");
  if (!(params.managed_payments as { enabled?: boolean } | undefined)?.enabled) throw new ManagedRefusal("managed-flag-missing");
  for (const forbidden of ["automatic_tax", "adaptive_pricing", "currency", "payment_method_types"]) {
    if (forbidden in params) throw new ManagedRefusal(`forbidden-param-${forbidden}`);
  }
  const trial = (params.subscription_data as { trial_period_days?: number } | undefined)?.trial_period_days;
  if (trial !== TRIAL_DAYS) throw new ManagedRefusal("trial-days-wrong");
  const items = params.line_items as { quantity?: number }[] | undefined;
  if (!items || items.length !== 1 || items[0].quantity !== 1) throw new ManagedRefusal("line-items-wrong");
  if (!plan) throw new ManagedRefusal("plan-missing");
}

/**
 * Checks the session Stripe returned. Anything not Managed, not in the right mode, or
 * in a different currency is refused, and no URL is handed to the parent.
 * Response fields are the pinned mock contract until a real sandbox run confirms them.
 */
export function assertManagedSession(session: {
  mode?: string;
  url?: string | null;
  currency?: string | null;
  managed_payments?: { enabled?: boolean } | null;
  automatic_tax?: { enabled?: boolean } | null;
  adaptive_pricing?: { enabled?: boolean } | null;
}, plan: Plan): { url: string } {
  if (session.mode !== "subscription") throw new ManagedRefusal("response-wrong-mode");
  if (session.managed_payments?.enabled !== true) throw new ManagedRefusal("response-managed-not-enabled");
  if (session.automatic_tax?.enabled) throw new ManagedRefusal("response-automatic-tax-conflict");
  if (session.adaptive_pricing?.enabled) throw new ManagedRefusal("response-adaptive-pricing-conflict");
  if (session.currency && session.currency.toUpperCase() !== plan.currency) throw new ManagedRefusal("response-currency-drift");
  if (!session.url) throw new ManagedRefusal("response-no-url");
  return { url: session.url };
}
