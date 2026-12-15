import { NextResponse } from "next/server";
import { z } from "zod/v4";
import { env } from "@/lib/env";
import { verifyEvidence } from "@/lib/placementEvidence";
import { DEV_SECRET_PREFIX, signPlacement } from "@/lib/placementToken";
import { STAGING } from "@/lib/siteMode";

export const runtime = "nodejs";

const Body = z.object({ marks: z.record(z.string(), z.array(z.boolean()).max(5)) });

/**
 * Checks the parent-guided evidence on the server. Returns a signed completion only when
 * the rule ended the check. Raw answers are not stored or echoed back.
 */
export async function POST(req: Request) {
  // Staging: never mint a signed completion, so the dev fallback secret cannot produce a token.
  if (STAGING) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  const verdict = verifyEvidence(parsed.success ? parsed.data.marks : null);
  if (verdict.status === "incomplete") {
    return NextResponse.json({ status: "incomplete", reason: verdict.reason }, { status: 200 });
  }
  // Refuse to sign with the development default secret outside staging.
  const secret = env.SESSION_SECRET;
  if (secret.startsWith(DEV_SECRET_PREFIX) && process.env.SITE_STAGING === "0") {
    return NextResponse.json({ error: "The check cannot be completed right now." }, { status: 500 });
  }
  const token = signPlacement({ status: verdict.status, level: verdict.suggestedLevel }, secret);
  return NextResponse.json({ status: verdict.status, suggestedLevel: verdict.suggestedLevel, reason: verdict.reason, token });
}
