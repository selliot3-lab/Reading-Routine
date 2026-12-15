import { beforeAll, describe, expect, it } from "vitest";

// Canada is the pilot market; enable it so the test reaches the placement gate.
let POST: (req: Request) => Promise<Response>;
beforeAll(async () => {
  process.env.PAID_SIGNUP_COUNTRIES = "CA";
  process.env.SITE_STAGING = "0";
  ({ POST } = await import("../src/app/api/signup/route"));
});

// The gate runs before any database call, so these tests need no database.
const child = (extra: Record<string, unknown> = {}) => ({
  firstName: "Sam",
  age: 6,
  pronouns: "they",
  interests: ["dinosaurs"],
  favouriteThings: null,
  specialPeople: [],
  pets: [],
  ...extra,
});

const body = (children: unknown[]) => ({
  email: "parent@example.com",
  firstName: "Pat",
  deliveryTime: "19:30",
  timezone: "America/Vancouver",
  consent: true,
  country: "CA",
  children,
});

const post = (b: unknown) => POST(new Request("http://test/api/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }));

describe("signup cannot place a child without a signed check", () => {
  it("a child with no check (blank) is refused before anything is written", async () => {
    const res = await post(body([child()]));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/reading check/i);
  });

  it("an old-style placement array (no signed token) is refused", async () => {
    const res = await post(body([child({ placement: { 1: [true, true, true, true, true] } })]));
    expect(res.status).toBe(400);
  });

  it("age and lesson hints cannot stand in for the check", async () => {
    const res = await post(body([child({ age: 12, lesson: 36, placementLesson: 36, level: 36 })]));
    expect(res.status).toBe(400);
  });

  it("a forged token is refused", async () => {
    const res = await post(body([child({ placementToken: "forged.token" })]));
    expect(res.status).toBe(400);
  });
});
