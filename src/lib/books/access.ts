/**
 * Who may open a printed book, in every mode. The emailed link is a bearer
 * token only for the routine it names: the signed-in parent must also own the
 * child, and that parent must still be entitled (not cancelled, not paused).
 * Pure, so the rule is tested without a database.
 */
export type BookAccessInput = {
  /** The parent signed in on this request, or null when signed out. */
  sessionParentId: string | null;
  /** The parent who owns the child named by the routine. */
  childParentId: string;
  /** Entitlement of the child's parent, decided by the caller from the stored row (or the pilot check). */
  entitled: boolean;
};

export function bookAccessAllowed(input: BookAccessInput): boolean {
  return Boolean(input.sessionParentId) && input.sessionParentId === input.childParentId && input.entitled;
}
