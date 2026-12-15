/**
 * Synthetic owner-pilot fixtures. Pure data for tests and local seeding only.
 * Nothing here is a real person, address, price, Stripe ID or enrolment.
 * Emails use the reserved .invalid domain. Names are invented. Billing
 * details are country codes only. Prices and IDs are not included: the
 * pilot takes test-mode price IDs from the owner's local environment.
 */
import type { SubscriptionFixtureStatus } from "./entitlement";

export type FixtureFamily = {
  id: "ca-family" | "us-family";
  parentEmail: string;
  parentFirstName: string;
  country: "CA" | "US";
  currency: "CAD" | "USD";
  /** Billing address country, deliberately separate from the signup country in the US case. */
  billingCountry: "CA" | "US";
  timezone: string;
  deliveryTime: string;
  child: { firstName: string; age: number; pronouns: "she" | "he" | "they" };
};

export const CA_FAMILY: FixtureFamily = {
  id: "ca-family",
  parentEmail: "pilot-ca-parent@example.invalid",
  parentFirstName: "Pat",
  country: "CA",
  currency: "CAD",
  billingCountry: "CA",
  timezone: "America/Vancouver",
  deliveryTime: "19:30",
  child: { firstName: "Sam (fixture)", age: 6, pronouns: "they" },
};

/** US scenario: signup country and billing country differ, so the tests can see which one is checked. */
export const US_FAMILY: FixtureFamily = {
  id: "us-family",
  parentEmail: "pilot-us-parent@example.invalid",
  parentFirstName: "Robin",
  country: "US",
  currency: "USD",
  billingCountry: "CA",
  timezone: "America/New_York",
  deliveryTime: "19:30",
  child: { firstName: "Alex (fixture)", age: 7, pronouns: "she" },
};

/** Subscription states the pilot must prove, one family per state where useful. */
export const FIXTURE_STATES: SubscriptionFixtureStatus[] = ["none", "trialing", "active", "past_due", "canceled", "paused"];
