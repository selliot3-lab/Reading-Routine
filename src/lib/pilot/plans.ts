/**
 * The only product: the digital Reading Routine subscription. No workshop, add-on or
 * one-off product exists in this code. Prices are fixed per currency in the table
 * below and are chosen on the server. The client never sends an amount or a Price ID.
 *
 * Owner decision: fixed local-currency sticker prices, not converted from CAD.
 * Monthly 10 and annual 100 in each currency, with a 14-day free trial.
 * Only CAD (Canada) is enabled for checkout. USD, GBP and EUR are defined so they can
 * be verified in Stripe, but they stay unauthorised for checkout until the owner
 * approves each market. Other currencies are candidates only and are not defined here.
 */
export const TRIAL_DAYS = 14;

export type PlanId = "monthly" | "annual";
export type Currency = "CAD" | "USD" | "GBP" | "EUR";

export type Plan = {
  id: PlanId;
  label: string;
  currency: Currency;
  /** Whole major units, e.g. 10 means 10.00 in that currency. */
  amountMajor: number;
  amountCents: number;
  interval: "month" | "year";
};

const amounts: Record<Currency, { monthly: number; annual: number }> = {
  CAD: { monthly: 10, annual: 100 },
  USD: { monthly: 10, annual: 100 },
  GBP: { monthly: 10, annual: 100 },
  EUR: { monthly: 10, annual: 100 },
};

/** Every (plan, currency) pair the app knows about. Checkout also needs market authorisation. */
export const PLANS: Record<`${PlanId}:${Currency}`, Plan> = Object.fromEntries(
  (Object.keys(amounts) as Currency[]).flatMap((cur) =>
    (["monthly", "annual"] as const).map((id) => {
      const major = amounts[cur][id];
      const plan: Plan = {
        id,
        label: id === "monthly" ? "Monthly" : "Annual",
        currency: cur,
        amountMajor: major,
        amountCents: major * 100,
        interval: id === "monthly" ? "month" : "year",
      };
      return [`${id}:${cur}`, plan];
    }),
  ),
) as Record<`${PlanId}:${Currency}`, Plan>;

/** Currencies with a sticker price in this code. Not the same as being authorised for checkout. */
export const CURRENCIES = Object.keys(amounts) as Currency[];

/**
 * Markets authorised for real or sandbox checkout, from server config. The default is Canada
 * only. Anything not listed is refused at checkout, with no conversion and no fallback.
 */
export function authorisedCurrencies(env: Record<string, string | undefined>): Currency[] {
  const list = (env.PILOT_CHECKOUT_CURRENCIES ?? "CAD").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  return CURRENCIES.filter((c) => list.includes(c));
}

export const isPlanId = (v: unknown): v is PlanId => v === "monthly" || v === "annual";

/** Plan for a plan ID in a currency, or null when that currency has no price. */
export function planFor(id: unknown, currency: string): Plan | null {
  if (!isPlanId(id)) return null;
  return PLANS[`${id}:${currency.toUpperCase() as Currency}`] ?? null;
}

/** The server-side env var that holds a Stripe Price ID, one per plan and currency. */
export function priceEnvName(plan: Plan): string {
  return `STRIPE_PRICE_${plan.id.toUpperCase()}_${plan.currency}`;
}

/** Minimal shape of a Stripe Price this module needs. Matches the real object's fields. */
export type PriceFacts = {
  id: string;
  active: boolean;
  currency: string;
  unit_amount: number | null;
  type: string;
  recurring: { interval: string; interval_count: number } | null;
  product: string | { id: string; active?: boolean } | null;
};

export type PriceCheck = { ok: true } | { ok: false; reason: string };

/**
 * Verifies a Price retrieved from Stripe against the plan being sold. Any mismatch in
 * product, currency, interval, amount or status refuses checkout. Nothing is converted.
 */
export function verifyPrice(price: PriceFacts, plan: Plan, productId: string | null): PriceCheck {
  if (!productId) return { ok: false, reason: "STRIPE_PRODUCT_ID is not set" };
  if (!price.id.startsWith("price_")) return { ok: false, reason: "Price ID is malformed" };
  if (!price.active) return { ok: false, reason: "price is not active" };
  if (price.type !== "recurring" || !price.recurring) return { ok: false, reason: "price is not recurring" };
  const productOf = typeof price.product === "string" ? price.product : price.product?.id;
  if (productOf !== productId) return { ok: false, reason: "price belongs to another product" };
  if (price.currency.toUpperCase() !== plan.currency) return { ok: false, reason: `price currency is not ${plan.currency}` };
  if (price.recurring.interval !== plan.interval) return { ok: false, reason: `price interval is not ${plan.interval}` };
  if (price.recurring.interval_count !== 1) return { ok: false, reason: "price interval_count is not 1" };
  if (price.unit_amount !== plan.amountCents) return { ok: false, reason: "price amount does not match the approved amount" };
  return { ok: true };
}

/** Price ID from server-side config for one plan and currency, or null if not set. */
export function priceIdFor(plan: Plan, env: Record<string, string | undefined>): string | null {
  const v = env[priceEnvName(plan)];
  return v && v.trim() ? v.trim() : null;
}

/**
 * Terms shown before the parent pays. Stripe's native trial reminders (trial over 7 days)
 * cover the trial ending, so the app sends no reminder of its own.
 */
export function planTerms(plan: Plan, startedAt: Date) {
  const firstBillingAt = new Date(startedAt.getTime() + TRIAL_DAYS * 86_400_000);
  return {
    trialDays: TRIAL_DAYS,
    amountMajor: plan.amountMajor,
    currency: plan.currency,
    renewalFeeLabel: `${plan.currency} ${plan.amountMajor.toFixed(2)} per ${plan.interval}`,
    firstBillingAt,
    cancelBefore: firstBillingAt,
  };
}
