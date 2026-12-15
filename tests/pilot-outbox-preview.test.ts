import { describe, expect, it } from "vitest";
import { isOwnerOutboxFile, isSafeOutboxName, ownerOutboxFiles, sanitiseForOutbox } from "../src/lib/pilot/outbox";
import { localStripeMock } from "../src/lib/pilot";

const OWNER = "owner.test@example.invalid";
const OTHER = "other.test@example.invalid";
const stamp = "2026-12-15T10-00-00";

describe("owner outbox: only the owner's own files", () => {
  const names = [
    `${stamp}-${sanitiseForOutbox(OWNER)}.html`,
    `${stamp}-${sanitiseForOutbox(OWNER)}-routine.pdf`,
    `${stamp}-${sanitiseForOutbox(OTHER)}.html`,
    `${stamp}-${sanitiseForOutbox(OTHER)}-routine.pdf`,
    "notes.txt",
  ];

  it("lists exactly the owner's email and attachments", () => {
    expect(ownerOutboxFiles(names, OWNER)).toEqual([names[1], names[0]].sort().reverse());
  });

  it("never matches another address, even one that contains the owner's sanitised text", () => {
    expect(isOwnerOutboxFile(`${stamp}-${sanitiseForOutbox(OTHER)}.html`, OWNER)).toBe(false);
    expect(isOwnerOutboxFile(`${stamp}-x${sanitiseForOutbox(OWNER)}.html`, OWNER)).toBe(false);
  });

  it("refuses path tricks and odd names", () => {
    for (const bad of ["../secret.pdf", "/etc/passwd", ".hidden.html", `a/${sanitiseForOutbox(OWNER)}.html`, `x..-${sanitiseForOutbox(OWNER)}.html`]) {
      expect(isSafeOutboxName(bad)).toBe(false);
      expect(isOwnerOutboxFile(bad, OWNER)).toBe(false);
    }
  });
});

describe("Stripe mock hook: loopback only, pilot only", () => {
  it("is off when pilot mode is off, so the real Stripe API is used", () => {
    expect(localStripeMock("http://127.0.0.1:4402", false)).toBeNull();
  });
  it("accepts a loopback address in pilot mode", () => {
    expect(localStripeMock("http://127.0.0.1:4402", true)).toEqual({ host: "127.0.0.1", port: 4402, protocol: "http" });
  });
  it("refuses any non-loopback host, including https Stripe itself", () => {
    expect(() => localStripeMock("https://api.stripe.com", true)).toThrow();
    expect(() => localStripeMock("http://example.com:4402", true)).toThrow();
  });
});
