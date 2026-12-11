import { describe, expect, it } from "vitest";
import { localeFromPath, localePath, stripLocale } from "~/lib/i18n";

describe("localeFromPath", () => {
  it("reads the language from the first path segment", () => {
    expect(localeFromPath("/")).toBe("en");
    expect(localeFromPath("/bg")).toBe("bg");
    expect(localeFromPath("/ro/apartments/lady")).toBe("ro");
    expect(localeFromPath("/apartments/lady")).toBe("en");
  });

  // In-app navigation fetches loader data from "<path>.data"
  it("recognises loader data requests for the language home pages", () => {
    expect(localeFromPath("/bg.data")).toBe("bg");
    expect(localeFromPath("/ro.data")).toBe("ro");
    expect(localeFromPath("/bg/terms.data")).toBe("bg");
    expect(localeFromPath("/_root.data")).toBe("en");
  });

  it("does not treat English as a prefix", () => {
    expect(localeFromPath("/en")).toBe("en");
    expect(localeFromPath("/bgx")).toBe("en");
  });
});

describe("localePath and stripLocale", () => {
  it("round-trip paths for every language", () => {
    expect(localePath("en", "/terms")).toBe("/terms");
    expect(localePath("bg", "/")).toBe("/bg");
    expect(localePath("ro", "/terms")).toBe("/ro/terms");
    expect(stripLocale("/bg")).toBe("/");
    expect(stripLocale("/ro/terms")).toBe("/terms");
  });
});
