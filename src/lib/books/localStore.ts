/**
 * Owner pilot proof only: a private local book store. It exists so a real PDF can be proved
 * end to end without any external storage. It is refused unless pilot mode is on, the folder is
 * absolute, and the folder is outside the repository (so PDF bytes can never be committed).
 * Signed file links are HMAC-bound to one key and expire.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { env } from "../env";

export function localBookStoreDir(): string | null {
  if (env.BOOKS_STORAGE !== "local" || !env.PILOT_MODE) return null;
  const dir = env.BOOKS_LOCAL_DIR;
  if (!dir || !path.isAbsolute(dir)) return null;
  const rel = path.relative(process.cwd(), dir);
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) return null; // must be outside the working tree
  return dir;
}

export const isSafeBookKey = (key: string) => /^books\/[0-9A-Za-z_-]+\.pdf$/.test(key);

const sig = (key: string, exp: number) => createHmac("sha256", env.SESSION_SECRET).update(`local|${key}|${exp}`).digest("base64url");

export function localBookUrl(key: string, seconds: number, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + Math.min(600, Math.max(60, Math.floor(seconds)));
  return `${env.APP_URL.replace(/\/$/, "")}/api/pilot/books-local/${key}?e=${exp}&s=${sig(key, exp)}`;
}

export type LocalCheck = { ok: true } | { ok: false; reason: "malformed" | "forged" | "expired" };

export function checkLocalBookUrl(key: string, exp: string | null, s: string | null, now = Date.now()): LocalCheck {
  const e = Number(exp);
  if (!isSafeBookKey(key) || !exp || !Number.isInteger(e) || !s) return { ok: false, reason: "malformed" };
  const expected = Buffer.from(sig(key, e));
  const given = Buffer.from(s);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "forged" };
  if (Math.floor(now / 1000) > e) return { ok: false, reason: "expired" };
  return { ok: true };
}

export function writeLocalBook(key: string, bytes: Uint8Array): void {
  const dir = localBookStoreDir();
  if (!dir || !isSafeBookKey(key)) throw new Error("Local book store is not configured.");
  mkdirSync(path.join(dir, "books"), { recursive: true });
  writeFileSync(path.join(dir, key), bytes);
}

export function readLocalBook(key: string): Buffer | null {
  const dir = localBookStoreDir();
  if (!dir || !isSafeBookKey(key)) return null;
  try {
    return readFileSync(path.join(dir, key));
  } catch {
    return null;
  }
}
