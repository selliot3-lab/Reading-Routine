/**
 * Private book storage in a Supabase Storage bucket. The bucket must be
 * private (no public access). Files are only read through short-lived signed
 * URLs created on the server. Nothing here is configured by default: the owner
 * sets BOOKS_BUCKET, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see docs/books-setup.md).
 */
import { env } from "../env";
import { localBookStoreDir, localBookUrl, writeLocalBook } from "./localStore";

type FetchLike = typeof fetch;

export function booksStorageConfigured(): boolean {
  if (env.BOOKS_STORAGE === "local") return localBookStoreDir() !== null;
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && env.BOOKS_BUCKET);
}

function requireConfig() {
  if (!booksStorageConfigured()) {
    throw new Error("Book storage is not configured: set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and BOOKS_BUCKET");
  }
  return {
    base: env.SUPABASE_URL.replace(/\/$/, ""),
    key: env.SUPABASE_SERVICE_ROLE_KEY,
    bucket: env.BOOKS_BUCKET,
  };
}

/** Encodes each path segment but keeps the slashes. */
const encodePath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

/** Uploads one PDF to the private bucket, replacing any copy with the same key. */
export async function uploadBook(opts: { key: string; bytes: Uint8Array; contentType?: string; fetchImpl?: FetchLike }): Promise<void> {
  if (env.BOOKS_STORAGE === "local") {
    writeLocalBook(opts.key, opts.bytes);
    return;
  }
  const c = requireConfig();
  const res = await (opts.fetchImpl ?? fetch)(`${c.base}/storage/v1/object/${c.bucket}/${encodePath(opts.key)}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${c.key}`,
      apikey: c.key,
      "content-type": opts.contentType ?? "application/pdf",
      "x-upsert": "true",
    },
    body: opts.bytes as unknown as BodyInit,
  });
  if (!res.ok) throw new Error(`Upload of ${opts.key} failed with HTTP ${res.status}`);
}

/** A signed URL that works for `seconds` seconds (clamped to 60–600). */
export async function signedBookUrl(opts: { key: string; seconds: number; fetchImpl?: FetchLike }): Promise<string> {
  if (env.BOOKS_STORAGE === "local") {
    if (!localBookStoreDir()) throw new Error("Local book store is not configured.");
    return localBookUrl(opts.key, opts.seconds);
  }
  const c = requireConfig();
  const expiresIn = Math.min(600, Math.max(60, Math.floor(opts.seconds)));
  const res = await (opts.fetchImpl ?? fetch)(`${c.base}/storage/v1/object/sign/${c.bucket}/${encodePath(opts.key)}`, {
    method: "POST",
    headers: { authorization: `Bearer ${c.key}`, apikey: c.key, "content-type": "application/json" },
    body: JSON.stringify({ expiresIn }),
  });
  if (!res.ok) throw new Error(`Signing ${opts.key} failed with HTTP ${res.status}`);
  const body = (await res.json()) as { signedURL?: string };
  if (!body.signedURL) throw new Error("Signed URL response had no signedURL");
  return `${c.base}/storage/v1${body.signedURL}`;
}
