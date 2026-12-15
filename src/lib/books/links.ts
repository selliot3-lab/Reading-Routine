import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../env";

/**
 * Scoped, expiring links for the book download. A link names one routine
 * (by its token) and one book, and is signed with the server secret. Tampering
 * with either, or using it after it expires, is refused.
 */

const sign = (routineToken: string, bookId: string, exp: number) =>
  createHmac("sha256", env.SESSION_SECRET).update(`book|${routineToken}|${bookId}|${exp}`).digest("base64url");

export function bookLinkExpiry(now = Date.now()): number {
  const days = Number(env.BOOK_LINK_DAYS) || 14;
  return Math.floor(now / 1000) + days * 86400;
}

/** The email link: /b/<routine token>?e=<expiry>&s=<signature>. */
export function bookLink(routineToken: string, bookId: string, exp = bookLinkExpiry()): string {
  const base = env.APP_URL.replace(/\/$/, "");
  return `${base}/b/${routineToken}?e=${exp}&s=${sign(routineToken, bookId, exp)}`;
}

export type LinkCheck = { ok: true } | { ok: false; reason: "expired" | "forged" | "malformed" };

export function checkBookLink(opts: {
  routineToken: string;
  bookId: string;
  exp: string | null;
  sig: string | null;
  now?: number;
}): LinkCheck {
  const exp = Number(opts.exp);
  if (!opts.exp || !Number.isInteger(exp) || !opts.sig) return { ok: false, reason: "malformed" };
  const expected = Buffer.from(sign(opts.routineToken, opts.bookId, exp));
  const given = Buffer.from(opts.sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "forged" };
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (now > exp) return { ok: false, reason: "expired" };
  return { ok: true };
}
