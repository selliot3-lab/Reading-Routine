/**
 * Owner pilot safety rules. Pure functions so they can be tested without
 * Stripe, a database or the network. Pilot mode is off unless PILOT_MODE=1,
 * and when it is off these rules change nothing.
 */

/** Live-mode keys of any kind (secret, restricted, publishable). */
export function isLiveStripeKey(key: string): boolean {
  return /^(sk|rk|pk)_live_/.test(key.trim());
}

/**
 * In pilot mode the only Stripe key allowed is a test-mode secret key.
 * Throws with a plain reason. Never includes the key in the message.
 */
export function assertPilotStripeKey(key: string, pilotMode: boolean): void {
  if (!pilotMode) return;
  const k = key.trim();
  if (!k) throw new Error("Pilot mode needs a Stripe test-mode secret key. None is set.");
  if (isLiveStripeKey(k)) throw new Error("Pilot mode refuses live Stripe keys.");
  if (!/^sk_test_/.test(k)) throw new Error("Pilot mode needs a test-mode secret key (sk_test_).");
}

/** True when pilot mode must refuse a webhook event that came from live mode. */
export function pilotRefusesEvent(event: { livemode: boolean }, pilotMode: boolean): boolean {
  return pilotMode && event.livemode === true;
}

/**
 * Owner-only access for pilot pages. Closed unless pilot mode is on, the
 * visitor is signed in with an email, and that email is on the owner list.
 * Matching ignores case and spaces.
 */
export function ownerAllowed(opts: { pilotMode: boolean; signedInEmail: string | null; ownerEmails: string[] }): boolean {
  if (!opts.pilotMode || !opts.signedInEmail) return false;
  const who = opts.signedInEmail.trim().toLowerCase();
  if (!who) return false;
  return opts.ownerEmails.map((e) => e.trim().toLowerCase()).filter(Boolean).includes(who);
}

/**
 * Owner pilot browser tests: point the Stripe SDK at a local mock. Honoured only in pilot mode
 * and only for a loopback address. Anything else returns null, so the real Stripe API is used.
 */
export function localStripeMock(url: string | undefined, pilotMode: boolean): { host: string; port: number; protocol: "http" } | null {
  if (!pilotMode || !url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new Error("STRIPE_MOCK_URL is not a valid URL.");
  }
  if (u.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(u.hostname)) {
    throw new Error("Pilot mode only accepts a loopback Stripe mock.");
  }
  return { host: u.hostname, port: Number(u.port || 80), protocol: "http" };
}
