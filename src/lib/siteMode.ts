/**
 * Staging is the default. The site stays in staging (no sign-ups, payments, cron or
 * outgoing email) unless SITE_STAGING is explicitly set to "0". Fail closed.
 */
export const STAGING: boolean = process.env.SITE_STAGING !== "0";
