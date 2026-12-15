import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { EMBEDDED_FONTS, EMBEDDED_IMAGES } from "../src/lib/pdf/embedded-assets";

const decode = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

describe("embedded PDF assets", () => {
  it("every embedded font decodes to the exact original file", () => {
    for (const [name, url] of Object.entries(EMBEDDED_FONTS)) {
      expect(url.startsWith("data:font/woff;base64,")).toBe(true);
      expect(decode(url).equals(readFileSync(`assets/fonts/${name}`))).toBe(true);
    }
  });

  it("every embedded logo decodes to the exact original file", () => {
    for (const [path, url] of Object.entries(EMBEDDED_IMAGES)) {
      expect(url.startsWith("data:image/png;base64,")).toBe(true);
      expect(decode(url).equals(readFileSync(`public${path}`))).toBe(true);
    }
  });

  it("no PDF code reads the filesystem any more", () => {
    for (const f of ["src/lib/pdf/RoutinePdf.tsx", "src/lib/pdf/RoutinePrintPdf.tsx", "src/lib/pdf/ActivityPage.tsx"]) {
      expect(readFileSync(f, "utf8")).not.toMatch(/from "node:fs"|process\.cwd\(\)/);
    }
  });
});
