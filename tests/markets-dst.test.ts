import { describe, expect, it } from "vitest";
import { MARKETS, marketFor, paidSignupAllowed, priceLineFor } from "../src/lib/markets";
import { localDate, localMinutes } from "../src/lib/time";

describe("paid signup gate (fail closed)", () => {
  it("allows only a listed country that is also cleared in the code", () => {
    expect(paidSignupAllowed("CA", "CA")).toBe(true);
    expect(paidSignupAllowed("ca", "CA")).toBe(false); // codes are stored upper-case
    expect(paidSignupAllowed("US", "CA")).toBe(false); // not on the env list
    expect(paidSignupAllowed("US", "CA,US")).toBe(false); // on the env list, but still in review
    expect(paidSignupAllowed("ZZ", "CA,ZZ")).toBe(false); // unknown market
  });

  it("refuses a missing country and an empty allowlist", () => {
    expect(paidSignupAllowed(null, "CA")).toBe(false);
    expect(paidSignupAllowed(undefined, "CA")).toBe(false);
    expect(paidSignupAllowed("CA", "")).toBe(false);
  });

  it("shows a price only for cleared markets, and only for configured ones", () => {
    const prices = { CA: "$10 CAD a month" };
    expect(priceLineFor("CA", prices)).toBe("$10 CAD a month");
    expect(priceLineFor("US", prices)).toBeNull();
    expect(priceLineFor(null, prices)).toBeNull();
  });

  it("every market is in review or pilot, and the planned waves are listed", () => {
    expect(MARKETS.map((m) => m.code)).toEqual(["CA", "US", "GB", "IE", "AU", "NZ"]);
    expect(marketFor("CA")?.status).toBe("pilot");
    expect(MARKETS.filter((m) => m.code !== "CA").every((m) => m.status === "review")).toBe(true);
  });
});

describe("local-time sends across daylight saving", () => {
  const tz = "America/Toronto";

  it("spring forward: 18:30 local is 22:30 UTC on the day the clocks change", () => {
    // 2026-03-08 is the spring-forward day in Toronto; the clocks are on EDT (UTC-4) by the evening.
    const evening = new Date("2026-03-08T22:30:00Z");
    expect(localMinutes(tz, evening)).toBe(18 * 60 + 30);
    expect(localDate(tz, evening)).toBe("2026-03-08");
  });

  it("fall back: 18:30 local is 23:30 UTC once the clocks have gone back to EST", () => {
    const evening = new Date("2026-11-01T23:30:00Z");
    expect(localMinutes(tz, evening)).toBe(18 * 60 + 30);
    expect(localDate(tz, evening)).toBe("2026-11-01");
  });

  it("the same local time is one hour apart in UTC across the change, so no double or missed send", () => {
    const before = new Date("2026-03-07T23:30:00Z"); // 18:30 EST on the 7th (UTC-5)
    expect(localMinutes(tz, before)).toBe(18 * 60 + 30);
    const after = new Date("2026-03-08T22:30:00Z");
    expect(localMinutes(tz, after)).toBe(18 * 60 + 30);
    expect(localDate(tz, before)).not.toBe(localDate(tz, after));
  });
});
