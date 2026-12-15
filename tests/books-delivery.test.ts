import { describe, expect, it } from "vitest";
import { bookLink, checkBookLink } from "../src/lib/books/links";
import { parseManifest, validateManifest, bookStorageKey } from "../src/lib/books/manifest";

const token = "tok_test_routine";
const bookId = "B001";
const exp = 2_000_000_000;

describe("signed book links", () => {
  it("rejects a missing or malformed signature", () => {
    expect(checkBookLink({ routineToken: token, bookId, exp: null, sig: null })).toEqual({ ok: false, reason: "malformed" });
    expect(checkBookLink({ routineToken: token, bookId, exp: "abc", sig: "x" })).toEqual({ ok: false, reason: "malformed" });
  });

  it("refuses a forged signature", () => {
    const r = checkBookLink({ routineToken: token, bookId, exp: String(exp), sig: "not-the-signature", now: exp - 10 });
    expect(r).toEqual({ ok: false, reason: "forged" });
  });

  it("refuses an expired link even with a valid signature", () => {
    // Build a real link, then check it after expiry.
    const url = new URL(bookLink(token, bookId, exp));
    const r = checkBookLink({
      routineToken: token,
      bookId,
      exp: url.searchParams.get("e"),
      sig: url.searchParams.get("s"),
      now: (exp + 1) * 1000,
    });
    expect(r).toEqual({ ok: false, reason: "expired" });
  });

  it("accepts a valid, unexpired link", () => {
    const url = new URL(bookLink(token, bookId, exp));
    const r = checkBookLink({
      routineToken: token,
      bookId,
      exp: url.searchParams.get("e"),
      sig: url.searchParams.get("s"),
      now: (exp - 10) * 1000,
    });
    expect(r).toEqual({ ok: true });
  });

  it("refuses a link moved to a different book", () => {
    const url = new URL(bookLink(token, bookId, exp));
    const r = checkBookLink({
      routineToken: token,
      bookId: "B002",
      exp: url.searchParams.get("e"),
      sig: url.searchParams.get("s"),
      now: (exp - 10) * 1000,
    });
    expect(r).toEqual({ ok: false, reason: "forged" });
  });
});

const HEADER = "book_id,week,night,title,pdf,curriculum_reference,school_stage,purpose,format,email_subject,review_gate,sha256";

describe("manifest", () => {
  it("parses rows and reports a count problem for a tiny fixture", () => {
    const csv = [HEADER, "001,1,1,Alpha,001.pdf,1,K,Phonics,Foldable mini-book, Letter landscape,Subj,review,abc"].join("\n");
    const rows = parseManifest(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("nightly");
    expect(validateManifest(rows).length).toBeGreaterThan(0);
  });

  it("builds a private storage key per book", () => {
    expect(bookStorageKey("001")).toBe("books/001.pdf");
  });
});
