import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { verifyEvidence } from "../src/lib/placementEvidence";
import { levelFromPlacementToken, PlacementRequired, signPlacement, verifyPlacementToken } from "../src/lib/placementToken";

const SECRET = "test-secret-for-placement-tokens-only-0123456789";

// The verify route reads staging at import time, so load it per environment.
type VerifyPost = (req: Request) => Promise<Response>;
async function loadVerify(siteStaging: string | undefined): Promise<VerifyPost> {
  vi.resetModules();
  vi.stubEnv("SESSION_SECRET", SECRET);
  if (siteStaging === undefined) vi.stubEnv("SITE_STAGING", "");
  else vi.stubEnv("SITE_STAGING", siteStaging);
  const mod = await import("../src/app/api/placement/verify/route");
  return mod.POST;
}
const verifyRequest = (marks: unknown) =>
  new Request("http://test/api/placement/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ marks }) });
const all = [true, true, true, true, true];

describe("blank or abandoned checks cannot place", () => {
  it("a blank check (no marks) is incomplete", () => {
    expect(verifyEvidence({}).status).toBe("incomplete");
    expect(verifyEvidence(null).status).toBe("incomplete");
    expect(verifyEvidence(undefined).status).toBe("incomplete");
  });

  it("a check abandoned part way through a checkpoint is incomplete", () => {
    expect(verifyEvidence({ 1: [true, true, true] }).status).toBe("incomplete");
  });

  it("a check abandoned between checkpoints is incomplete", () => {
    expect(verifyEvidence({ 1: all }).status).toBe("incomplete");
  });

  it("a parent's stop for today sends nothing, so it is incomplete", () => {
    expect(verifyEvidence({ 1: [true, true] }).status).toBe("incomplete");
  });

  it("malformed input is incomplete, never a level", () => {
    expect(verifyEvidence({ 1: "yes" })).toMatchObject({ status: "incomplete" });
    expect(verifyEvidence({ 2: all })).toMatchObject({ status: "incomplete" });
    expect(verifyEvidence({ 1: [true, 1] })).toMatchObject({ status: "incomplete" });
  });
});

describe("early stop never advances", () => {
  it("two misses on Level 6 stop the check and suggest Level 1, never Level 6", () => {
    const v = verifyEvidence({ 1: all, 6: [false, false] });
    expect(v.status).toBe("stopped");
    if (v.status !== "incomplete") expect(v.suggestedLevel).toBe(1);
  });

  it("a stop must be on the second miss; words read after it are rejected", () => {
    expect(verifyEvidence({ 1: all, 6: [false, false, true, true, true] }).status).toBe("incomplete");
  });

  it("recording a later checkpoint after a stop is rejected", () => {
    expect(verifyEvidence({ 1: all, 6: [false, false], 12: all }).status).toBe("incomplete");
  });

  it("a stop with one miss is not a stop", () => {
    expect(verifyEvidence({ 1: all, 6: [true, false, true, true, true] }).status).toBe("incomplete");
  });
});

describe("a correct check can suggest a relevant prior skill", () => {
  it("passing 1, 6 and 12 but missing two on 18 suggests Level 12 (the last level read well)", () => {
    const v = verifyEvidence({ 1: all, 6: all, 12: all, 18: [false, false] });
    expect(v.status).toBe("stopped");
    if (v.status !== "incomplete") expect(v.suggestedLevel).toBe(12);
  });

  it("every checkpoint read well suggests the last checkpoint as a starting point", () => {
    const full = Object.fromEntries([1, 6, 12, 18, 24, 30, 36].map((l) => [l, all]));
    const v = verifyEvidence(full);
    expect(v.status).toBe("complete");
    if (v.status !== "incomplete") expect(v.suggestedLevel).toBe(36);
  });
});

describe("signed completion: tampering and expiry are refused", () => {
  const claim = { status: "stopped" as const, level: 12 };

  it("a token signed with the secret verifies, and carries only the outcome", () => {
    const t = signPlacement(claim, SECRET);
    expect(verifyPlacementToken(t, SECRET)).toMatchObject({ level: 12, status: "stopped" });
    expect(Buffer.from(t.split(".")[0], "base64url").toString()).not.toMatch(/word|answer|name/i);
  });

  it("a changed level, a wrong secret or an expired token is refused", () => {
    const t = signPlacement(claim, SECRET);
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ v: 1, status: "complete", level: 36, iat: 1, exp: 9e9 })).toString("base64url");
    expect(verifyPlacementToken(`${forged}.${sig}`, SECRET)).toBeNull();
    expect(verifyPlacementToken(t, "another-secret-entirely-0123456789abcdefgh")).toBeNull();
    const old = signPlacement(claim, SECRET, Date.now() - 3 * 60 * 60 * 1000);
    expect(verifyPlacementToken(old, SECRET)).toBeNull();
    expect(body).toBeTruthy();
  });
});

describe("age and grade cannot bypass the check", () => {
  it("with no token, no level is set, whatever the age or lesson", () => {
    // Signup's only level input is the token. Age and lesson numbers are never passed in.
    expect(() => levelFromPlacementToken(undefined, SECRET)).toThrow(PlacementRequired);
    expect(() => levelFromPlacementToken("", SECRET)).toThrow(PlacementRequired);
  });

  it("with a valid token, the level comes from the check, not from anything else", () => {
    const t = signPlacement({ status: "complete", level: 6 }, SECRET);
    expect(levelFromPlacementToken(t, SECRET)).toBe(6);
  });
});

describe("the verify route in production mode: blank cannot place, a finished check gets a token", () => {
  let post: VerifyPost;
  beforeAll(async () => {
    post = await loadVerify("0");
  });
  afterAll(() => vi.unstubAllEnvs());

  it("a blank check returns incomplete and no token", async () => {
    const res = await post(verifyRequest({}));
    const body = await res.json();
    expect(body.status).toBe("incomplete");
    expect(body.token).toBeUndefined();
  });

  it("a stopped check returns a token for the suggested level and no answers", async () => {
    const body = await (await post(verifyRequest({ 1: all, 6: [false, false] }))).json();
    expect(body.status).toBe("stopped");
    expect(body.suggestedLevel).toBe(1);
    expect(body.token).toBeTruthy();
    expect(JSON.stringify(body)).not.toMatch(/Got it|true|false/);
  });
});

describe("the verify route in staging: never mints a token", () => {
  it("refuses a finished check with 404 and no token, even with a valid-looking check", async () => {
    const post = await loadVerify(undefined);
    const res = await post(verifyRequest({ 1: all, 6: [false, false] }));
    expect(res.status).toBe(404);
    const text = await res.text();
    expect(text).not.toMatch(/token/);
    vi.unstubAllEnvs();
  });
});
