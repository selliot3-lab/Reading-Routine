import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A signed completion for one child's parent-guided check. It carries only the outcome
 * (the suggested level, the check status and its expiry). It never carries answers,
 * names or notes. Signup accepts a child's starting point only with a valid token.
 */
/**
 * pid and cid bind a token to one parent and one child draft (owner pilot). Tokens without them
 * are the production shape and are only accepted where no binding is asked for.
 */
export type PlacementClaim = { v: 1; status: "stopped" | "complete"; level: number; iat: number; exp: number; pid?: string; cid?: string };
export type PlacementBinding = { parentId: string; childId: string };

const TTL_SECONDS = 2 * 60 * 60;
export const DEV_SECRET_PREFIX = "dev-only-secret";

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url").toString("utf8");

function sign(body: string, secret: string) {
  return createHmac("sha256", secret).update(`placement|${body}`).digest("base64url");
}

export function signPlacement(
  input: { status: "stopped" | "complete"; level: number },
  secret: string,
  now = Date.now(),
  binding?: PlacementBinding,
): string {
  const iat = Math.floor(now / 1000);
  const claim: PlacementClaim = {
    v: 1,
    status: input.status,
    level: input.level,
    iat,
    exp: iat + TTL_SECONDS,
    ...(binding ? { pid: binding.parentId, cid: binding.childId } : {}),
  };
  const body = b64(JSON.stringify(claim));
  return `${body}.${sign(body, secret)}`;
}

/** Returns the claim only when the signature, version, status, level and expiry are all valid. */
export function verifyPlacementToken(token: unknown, secret: string, now = Date.now()): PlacementClaim | null {
  if (typeof token !== "string" || token.length > 800) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body, secret));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  let claim: PlacementClaim;
  try {
    claim = JSON.parse(unb64(body)) as PlacementClaim;
  } catch {
    return null;
  }
  if (claim.v !== 1 || (claim.status !== "stopped" && claim.status !== "complete")) return null;
  if (!Number.isInteger(claim.level) || claim.level < 1 || claim.level > 36) return null;
  if (Math.floor(now / 1000) > claim.exp) return null;
  return claim;
}

/**
 * The only way signup decides a child's starting level. Age, grade, lesson numbers and
 * any older test are not inputs. Without a valid token, the child cannot be placed.
 */
export function levelFromPlacementToken(token: unknown, secret: string, now = Date.now(), binding?: PlacementBinding): number {
  const claim = verifyPlacementToken(token, secret, now);
  if (!claim) throw new PlacementRequired();
  // A bound check is only accepted for the exact parent and child it was issued to.
  if (binding && (claim.pid !== binding.parentId || claim.cid !== binding.childId)) throw new PlacementRequired();
  return claim.level;
}

export class PlacementRequired extends Error {
  constructor() {
    super("Finish the reading check before continuing.");
    this.name = "PlacementRequired";
  }
}
