import { describe, expect, it } from "vitest";
import { ALL_METRIC_KEYS } from "@/lib/domain/metrics";
import { RULER_STEP_OPTIONS } from "@/lib/domain/timeline";
import {
  formatLeadLabel,
  formatLeadShort,
  getDictionary,
  resolveInitialLocale,
  SUPPORTED_LOCALES,
} from "./index";

describe("internationalization (EN & HU)", () => {
  it("provides complete metric and ruler step translations for every supported locale", () => {
    expect(SUPPORTED_LOCALES.map((l) => l.code)).toEqual(["en", "hu"]);

    for (const loc of SUPPORTED_LOCALES) {
      const dict = getDictionary(loc.code);
      expect(dict.locale).toBe(loc.code);
      for (const key of ALL_METRIC_KEYS) {
        expect(dict.metrics[key].label.length).toBeGreaterThan(0);
        expect(dict.metrics[key].shortLabel.length).toBeGreaterThan(0);
        expect(dict.metrics[key].description.length).toBeGreaterThan(0);
      }
      for (const step of RULER_STEP_OPTIONS) {
        expect(dict.timeline.rulerStepLabels[step].length).toBeGreaterThan(0);
        expect(
          dict.timeline.rulerStepDescriptions[step].length
        ).toBeGreaterThan(0);
      }
    }
  });

  it("resolves initial locale with URL > stored > navigator > default en priority", () => {
    expect(
      resolveInitialLocale({
        urlLang: "hu",
        storedLang: "en",
        navigatorLang: "en-US",
      })
    ).toBe("hu");
    expect(
      resolveInitialLocale({
        urlLang: null,
        storedLang: "hu",
        navigatorLang: "en-US",
      })
    ).toBe("hu");
    expect(
      resolveInitialLocale({
        urlLang: null,
        storedLang: null,
        navigatorLang: "hu-HU",
      })
    ).toBe("hu");
    expect(
      resolveInitialLocale({
        urlLang: null,
        storedLang: null,
        navigatorLang: "de-DE",
      })
    ).toBe("en");
  });

  it("formats lead times cleanly in English and Hungarian for hours, days, and mixed values", () => {
    expect(formatLeadShort(0, "en")).toBe("Latest");
    expect(formatLeadShort(0, "hu")).toBe("Legfr.");
    expect(formatLeadShort(6, "en")).toBe("-6h");
    expect(formatLeadShort(6, "hu")).toBe("-6ó");
    expect(formatLeadShort(72, "en")).toBe("D-3");
    expect(formatLeadShort(72, "hu")).toBe("-3n");
    expect(formatLeadShort(30, "en")).toBe("-1d 6h");
    expect(formatLeadShort(30, "hu")).toBe("-1n 6ó");

    expect(formatLeadLabel(0, "hu")).toBe("Legfrissebb (0n)");
    expect(formatLeadLabel(12, "hu")).toBe("12 órája (-12ó)");
    expect(formatLeadLabel(48, "hu")).toBe("2 napja (-2n)");
    expect(formatLeadLabel(30, "en")).toBe("1d 6h ago (-30h)");
  });
});
