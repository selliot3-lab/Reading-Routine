import { describe, expect, it } from "vitest";
import { bookAccessAllowed } from "@/lib/books/access";
import { isEntitled } from "@/lib/entitlement";

const owner = "parent-owner";
const other = "parent-other";

describe("book access", () => {
  it("allows the owner, signed in, entitled", () => {
    expect(bookAccessAllowed({ sessionParentId: owner, childParentId: owner, entitled: true })).toBe(true);
  });
  it("refuses when signed out", () => {
    expect(bookAccessAllowed({ sessionParentId: null, childParentId: owner, entitled: true })).toBe(false);
  });
  it("refuses another active, entitled family", () => {
    expect(bookAccessAllowed({ sessionParentId: other, childParentId: owner, entitled: true })).toBe(false);
  });
  it("refuses the owner once the subscription is no longer entitled", () => {
    expect(bookAccessAllowed({ sessionParentId: owner, childParentId: owner, entitled: false })).toBe(false);
  });
  it("entitlement rules: trialing and active only in production; canceled, unpaid and paused refused", () => {
    expect(isEntitled("active", false)).toBe(true);
    expect(isEntitled("trialing", false)).toBe(true);
    expect(isEntitled("canceled", false)).toBe(false);
    expect(isEntitled("past_due", false)).toBe(false);
    expect(isEntitled("active", true)).toBe(false);
  });
});
