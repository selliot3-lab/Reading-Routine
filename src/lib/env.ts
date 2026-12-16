/**
 * Central place for configuration. Everything that touches children's data
 * is configured for Canadian regions (see README → "Canadian data residency").
 */
function opt(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const env = {
  APP_URL: opt("APP_URL", "http://localhost:3000"),
  /** Comma-separated ISO country codes allowed to pay (fail closed). Pilot: CA. */
  PAID_SIGNUP_COUNTRIES: opt("PAID_SIGNUP_COUNTRIES", "CA"),
  DATABASE_URL: opt("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/reading_routine"),
  /** Signs login sessions and one-click links. At least 32 random characters. */
  SESSION_SECRET: opt("SESSION_SECRET", "dev-only-secret-change-me-dev-only-secret"),
  CRON_SECRET: opt("CRON_SECRET", "dev-cron-secret"),
  ADMIN_EMAILS: opt("ADMIN_EMAILS")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),

  // Claude through Amazon Bedrock, Canada (Central)
  AWS_REGION: opt("AWS_REGION", "ca-central-1"),
  BEDROCK_MODEL_ID: opt("BEDROCK_MODEL_ID", "anthropic.claude-opus-5-5"),
  BEDROCK_FALLBACK_MODEL_ID: opt("BEDROCK_FALLBACK_MODEL_ID", "anthropic.claude-opus-4-8"),
  /** "bedrock" in production; "mock" writes a canned story so the app runs without AWS. */
  STORY_ENGINE: opt("STORY_ENGINE", "mock") as "bedrock" | "mock",
  /** Serve bedtime stories the founder hasn't approved yet ("1" in development and previews). */
  /** Synthetic story bank for the local owner browser run only (see grownUp.ts). Default: the real bank. */
  STORY_BANK: opt("STORY_BANK", "real") as "real" | "fixture",

  // Email: Amazon SES in ca-central-1. "outbox" saves emails to ./.outbox instead.
  EMAIL_TRANSPORT: opt("EMAIL_TRANSPORT", "outbox") as "ses" | "outbox",
  EMAIL_FROM: opt("EMAIL_FROM", "The Reading Routine <hello@thereadingroutine.ca>"),

  // Owner pilot (test mode only). Off unless PILOT_MODE=1. See docs/owner-pilot-plan.md.
  PILOT_MODE: opt("PILOT_MODE") === "1",
  PILOT_OWNER_EMAILS: opt("PILOT_OWNER_EMAILS")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),

  // Stripe
  STRIPE_SECRET_KEY: opt("STRIPE_SECRET_KEY"),
  STRIPE_WEBHOOK_SECRET: opt("STRIPE_WEBHOOK_SECRET"),
  /** Owner pilot browser tests only: a loopback Stripe mock. Refused outside pilot mode. */
  STRIPE_MOCK_URL: opt("STRIPE_MOCK_URL"),
  STRIPE_PRICE_FIRST_CHILD: opt("STRIPE_PRICE_FIRST_CHILD"),
  STRIPE_PRICE_SIBLING: opt("STRIPE_PRICE_SIBLING"),
  // Owner-pilot Managed Payments (test mode). Server-side only. Blank means refused.
  /** Must be "1" before any Managed Checkout Session is created. Set by the owner for sandbox testing only. */
  PILOT_MANAGED_SANDBOX_APPROVED: opt("PILOT_MANAGED_SANDBOX_APPROVED"),
  /** The single product (digital subscription). Every plan Price must belong to it. */
  STRIPE_PRODUCT_ID: opt("STRIPE_PRODUCT_ID"),
  STRIPE_PRICE_MONTHLY_CAD: opt("STRIPE_PRICE_MONTHLY_CAD"),
  STRIPE_PRICE_ANNUAL_CAD: opt("STRIPE_PRICE_ANNUAL_CAD"),
  STRIPE_PRICE_MONTHLY_USD: opt("STRIPE_PRICE_MONTHLY_USD"),
  STRIPE_PRICE_ANNUAL_USD: opt("STRIPE_PRICE_ANNUAL_USD"),
  STRIPE_PRICE_MONTHLY_GBP: opt("STRIPE_PRICE_MONTHLY_GBP"),
  STRIPE_PRICE_ANNUAL_GBP: opt("STRIPE_PRICE_ANNUAL_GBP"),
  STRIPE_PRICE_MONTHLY_EUR: opt("STRIPE_PRICE_MONTHLY_EUR"),
  STRIPE_PRICE_ANNUAL_EUR: opt("STRIPE_PRICE_ANNUAL_EUR"),
  /** Currencies authorised for checkout. Default CAD only. USD and others need owner approval. */
  PILOT_CHECKOUT_CURRENCIES: opt("PILOT_CHECKOUT_CURRENCIES", "CAD"),
  TRIAL_DAYS: Number(opt("TRIAL_DAYS", "14")),

  // Printed books in private Supabase Storage. Off until the owner sets it up
  // (docs/books-setup.md). SUPABASE_SERVICE_ROLE_KEY is a secret: server only.
  BOOK_DELIVERY: opt("BOOK_DELIVERY", "off") as "on" | "off",
  BOOKS_BUCKET: opt("BOOKS_BUCKET", "reading-routine-books"),
  SUPABASE_URL: opt("SUPABASE_URL"),
  SUPABASE_SERVICE_ROLE_KEY: opt("SUPABASE_SERVICE_ROLE_KEY"),
  /** How long the emailed download link works, in days. */
  BOOK_LINK_DAYS: opt("BOOK_LINK_DAYS", "14"),
  /** Owner pilot proof only: "local" keeps book PDFs in a private folder outside the repo. Needs PILOT_MODE. */
  BOOKS_STORAGE: opt("BOOKS_STORAGE", "supabase") as "supabase" | "local",
  BOOKS_LOCAL_DIR: opt("BOOKS_LOCAL_DIR"),
  /** How long the file link behind it works, in seconds (60–600). */
  BOOK_DOWNLOAD_SECONDS: opt("BOOK_DOWNLOAD_SECONDS", "300"),
};

export const isStripeConfigured = () => Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_FIRST_CHILD);
