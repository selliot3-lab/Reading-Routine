/**
 * Which parents receive a nightly routine, by subscription status. Pure, so it can
 * be tested without a database or Stripe. routine.ts uses this list for dispatch.
 * A paused parent is never dispatched, whatever the status.
 */
export const ENTITLED_STATUSES = ["trialing", "active"] as const;

export type SubscriptionFixtureStatus = "none" | "trialing" | "active" | "past_due" | "canceled" | "paused" | "incomplete";

export function isEntitled(subscriptionStatus: string, paused: boolean): boolean {
  return !paused && (ENTITLED_STATUSES as readonly string[]).includes(subscriptionStatus);
}

/**
 * Owner pilot only. past_due stays entitled while Stripe retries a failed renewal; the
 * subscription becomes unpaid or canceled (no entitlement) when Stripe gives up. Used only
 * when PILOT_MODE=1. Production keeps ENTITLED_STATUSES.
 */
export const PILOT_ENTITLED_STATUSES = ["trialing", "active", "past_due"] as const;

export function pilotEntitledStatuses(pilotMode: boolean): readonly string[] {
  return pilotMode ? PILOT_ENTITLED_STATUSES : ENTITLED_STATUSES;
}
