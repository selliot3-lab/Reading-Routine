import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { levelFromPlacementToken, PlacementRequired } from "@/lib/placementToken";
import { INTERESTS } from "@/lib/content";
import { env, isStripeConfigured } from "@/lib/env";
import { getStripe, subscriptionItems } from "@/lib/stripe";
import { createLoginLink } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { welcomeEmail } from "@/lib/emails";
import { paidSignupAllowed } from "@/lib/markets";
import { pilotPreflight } from "@/lib/pilot/signupGate";
import { buildManagedCheckoutParams, assertOutgoingParams, assertManagedSession, ManagedRefusal } from "@/lib/pilot/managedCheckout";
import { verifyPrice, type Plan, type PriceFacts } from "@/lib/pilot/plans";
import { STAGING } from "@/lib/siteMode";

const short = (max: number) => z.string().trim().max(max);

const Body = z.object({
  email: z.email().max(200),
  firstName: short(60).optional().default(""),
  deliveryTime: z.string().regex(/^\d{2}:\d{2}$/),
  timezone: short(60).refine((tz) => {
    try {
      new Intl.DateTimeFormat("en-CA", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone"),
  consent: z.literal(true),
  /** Owner pilot only: the plan the parent chose. Ignored when PILOT_MODE is off. */
  plan: z.enum(["monthly", "annual"]).optional(),
  /** Owner pilot only: billing location the parent gave. Ignored when PILOT_MODE is off. */
  billing: z.object({ country: z.string().trim().toUpperCase().length(2), region: short(40) }).optional(),
  /** ISO 3166-1 alpha-2, e.g. "CA". Signup is refused unless the country is cleared. */
  country: z.string().trim().toUpperCase().length(2),
  children: z
    .array(
      z.object({
        firstName: short(40).min(1),
        age: z.number().int().min(3).max(12),
        pronouns: z.enum(["she", "he", "they"]),
        interests: z.array(z.string()).max(20),
        favouriteThings: short(400).nullable(),
        specialPeople: z.array(z.object({ name: short(40), relation: short(40) })).max(10),
        pets: z.array(z.object({ name: short(40), kind: short(40) })).max(10),
        /** Signed completion from POST /api/placement/verify. The only way a starting level is set. */
        placementToken: z.string().max(800).optional().default(""),
      }),
    )
    .min(1)
    .max(6),
});

export async function POST(req: Request) {
  // Private preview: no accounts or trials are created.
  if (STAGING) return NextResponse.json({ error: "Sign-ups are not open yet." }, { status: 403 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Some details are missing or invalid. Please check the form." }, { status: 400 });
  }
  const b = parsed.data;
  // Fail closed: nothing is created, and no payment or trial starts, unless the country is cleared.
  let pilot: { plan: Plan; priceId: string; productId: string } | null = null;
  if (env.PILOT_MODE) {
    // Owner pilot: Managed Checkout only, test mode, authorised currency and plan. Nothing is written before this passes.
    const gate = pilotPreflight(
      {
        country: b.country,
        plan: b.plan,
        billingCountry: b.billing?.country,
        billingRegion: b.billing?.region,
        childCount: b.children.length,
        hasStripeKey: Boolean(env.STRIPE_SECRET_KEY),
      },
      process.env as Record<string, string | undefined>,
    );
    if (!gate.ok) return NextResponse.json({ error: "This signup cannot be started right now.", reason: gate.reason }, { status: gate.status });
    // The Price must match the approved plan on Stripe: product, currency, interval, amount, active.
    let price: unknown;
    try {
      price = await getStripe().prices.retrieve(gate.priceId, { expand: ["product"] });
    } catch {
      return NextResponse.json({ error: "This signup cannot be started right now.", reason: "price-unavailable" }, { status: 403 });
    }
    const check = verifyPrice(price as PriceFacts, gate.plan, gate.productId);
    if (!check.ok) return NextResponse.json({ error: "This signup cannot be started right now.", reason: "price-drift" }, { status: 403 });
    pilot = gate;
  } else if (!paidSignupAllowed(b.country, env.PAID_SIGNUP_COUNTRIES)) {
    return NextResponse.json({ error: "The Reading Routine is not available in your country yet." }, { status: 403 });
  }
  // Resolve every child's starting level before anything is written. No token, no placement.
  let levels: number[];
  try {
    levels = b.children.map((c) => levelFromPlacementToken(c.placementToken, env.SESSION_SECRET));
  } catch (e) {
    if (e instanceof PlacementRequired) {
      return NextResponse.json({ error: "Finish the reading check for each child before continuing." }, { status: 400 });
    }
    throw e;
  }
  const email = b.email.toLowerCase();
  const knownInterests = new Set(INTERESTS.map((i) => i.id));

  const existing = await db.query.parents.findFirst({ where: eq(schema.parents.email, email) });
  if (existing && ["trialing", "active", "past_due"].includes(existing.subscriptionStatus)) {
    return NextResponse.json(
      { error: "You already have an account with this email. Sign in to add a child or change settings." },
      { status: 409 },
    );
  }

  const [parent] = existing
    ? await db
        .update(schema.parents)
        .set({ firstName: b.firstName || null, deliveryTime: b.deliveryTime, timezone: b.timezone, country: b.country, consentAt: new Date() })
        .where(eq(schema.parents.id, existing.id))
        .returning()
    : await db
        .insert(schema.parents)
        .values({ email, firstName: b.firstName || null, deliveryTime: b.deliveryTime, timezone: b.timezone, country: b.country, consentAt: new Date() })
        .returning();

  // A restarted sign-up replaces any children from an unfinished attempt.
  await db.delete(schema.children).where(eq(schema.children.parentId, parent.id));
  const today = new Date().toISOString().slice(0, 10);
  const kids = await db
    .insert(schema.children)
    .values(
      b.children.map((c, i) => {
        return {
          parentId: parent.id,
          firstName: c.firstName,
          age: c.age,
          pronouns: c.pronouns,
          interests: c.interests.filter((i) => knownInterests.has(i)),
          favouriteThings: c.favouriteThings,
          specialPeople: c.specialPeople.filter((p) => p.name),
          pets: c.pets.filter((p) => p.name),
          // Raw answers are never stored. Only the verified starting level is kept.
          placement: null,
          level: levels[i],
          levelStartedAt: today,
        };
      }),
    )
    .returning();

  if (!pilot && !isStripeConfigured()) {
    // Development without Stripe: start the trial directly.
    const trialEndsAt = new Date(Date.now() + env.TRIAL_DAYS * 86_400_000);
    await db.update(schema.parents).set({ subscriptionStatus: "trialing", trialEndsAt }).where(eq(schema.parents.id, parent.id));
    const link = await createLoginLink(parent.id);
    await sendEmail({
      to: email,
      ...welcomeEmail({ childNames: kids.map((k) => k.firstName), deliveryTime: b.deliveryTime, trialEnds: trialEndsAt, accountLink: link }),
    });
    return NextResponse.json({ redirect: "/welcome" });
  }

  const stripe = getStripe();
  // Stripe only gets the parent's email: never the child's details.
  const customerId =
    parent.stripeCustomerId ?? (await stripe.customers.create({ email, metadata: { parentId: parent.id } })).id;
  if (!parent.stripeCustomerId) {
    await db.update(schema.parents).set({ stripeCustomerId: customerId }).where(eq(schema.parents.id, parent.id));
  }
  if (pilot) {
    // Managed Checkout only. A session that is not Managed, or differs from the plan, is refused and no URL is returned.
    const params = buildManagedCheckoutParams({ plan: pilot.plan, priceId: pilot.priceId, customerId, parentId: parent.id, appUrl: env.APP_URL });
    assertOutgoingParams(params as unknown as Record<string, unknown>, pilot.plan);
    const session = await stripe.checkout.sessions.create(params as unknown as Parameters<typeof stripe.checkout.sessions.create>[0]);
    try {
      return NextResponse.json({ redirect: assertManagedSession(session as unknown as Parameters<typeof assertManagedSession>[0], pilot.plan).url });
    } catch (e) {
      if (e instanceof ManagedRefusal) {
        return NextResponse.json({ error: "Checkout could not be started safely. No payment was taken.", reason: e.reason }, { status: 500 });
      }
      throw e;
    }
  }
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: subscriptionItems(kids.length),
    subscription_data: { trial_period_days: env.TRIAL_DAYS, metadata: { parentId: parent.id } },
    metadata: { parentId: parent.id },
    success_url: `${env.APP_URL}/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.APP_URL}/start`,
    allow_promotion_codes: true,
  });
  return NextResponse.json({ redirect: session.url });
}
