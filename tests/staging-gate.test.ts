import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("staging gate (fail closed)", () => {
  it("is on by default", async () => {
    vi.stubEnv("SITE_STAGING", "");
    const { STAGING } = await import("../src/lib/siteMode");
    expect(STAGING).toBe(true);
  });

  it("is only off when explicitly set to 0", async () => {
    vi.stubEnv("SITE_STAGING", "0");
    const { STAGING } = await import("../src/lib/siteMode");
    expect(STAGING).toBe(false);
  });
});
