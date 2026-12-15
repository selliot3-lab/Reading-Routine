import { currentParent } from "@/lib/auth";
import { env } from "@/lib/env";
import { ownerAllowed } from "@/lib/pilot";
import { entitledParentFor } from "@/lib/pilot/accountGate";

/**
 * Owner-only preview access. All of these must hold on the server for the same request:
 * pilot mode on, a live sign-in session, that account's email on the owner list, and an
 * entitled (confirmed, not cancelled) pilot account. The UI never decides this alone.
 * Returns the owner's parent row, or null.
 */
export async function ownerPreviewParent() {
  if (!env.PILOT_MODE) return null;
  const parent = await currentParent();
  if (!parent) return null;
  if (!ownerAllowed({ pilotMode: env.PILOT_MODE, signedInEmail: parent.email, ownerEmails: env.PILOT_OWNER_EMAILS })) return null;
  return (await entitledParentFor(parent.id)) ? parent : null;
}
