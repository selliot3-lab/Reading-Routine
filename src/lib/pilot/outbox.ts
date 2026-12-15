/**
 * Owner pilot: which local outbox files belong to a signed-in owner. Pure name matching, so it
 * can be tested without a filesystem. Files are named "<stamp>-<sanitised email>.html" for the
 * email, and "<stamp>-<sanitised email>-<attachment>" for attachments (see src/lib/email.ts).
 */
export const sanitiseForOutbox = (email: string) => email.toLowerCase().replace(/[^a-z0-9]/gi, "_");

/** Only plain file names: no separators, no dots at the start. Blocks path tricks. */
export function isSafeOutboxName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/.test(name) && !name.includes("..");
}

/** True when this file was written for exactly this email address. */
export function isOwnerOutboxFile(name: string, email: string): boolean {
  if (!isSafeOutboxName(name)) return false;
  const key = sanitiseForOutbox(email);
  if (name.endsWith(`-${key}.html`)) return true;
  return name.endsWith(".pdf") && name.includes(`-${key}-`);
}

/** The owner's own files only, newest name first. */
export function ownerOutboxFiles(names: string[], email: string): string[] {
  return names.filter((n) => isOwnerOutboxFile(n, email)).sort().reverse();
}
