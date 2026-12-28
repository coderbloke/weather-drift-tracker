import type { MetricChartGroup } from "@/lib/domain/metrics";
import type { ForecastRun, Locale } from "@/lib/domain/types";
import { enDictionary } from "./en";
import { huDictionary } from "./hu";
import { SUPPORTED_LOCALES, type TranslationDictionary } from "./types";

export { SUPPORTED_LOCALES };
export type { LocaleOption, TranslationDictionary } from "./types";

const DICTIONARIES: Record<Locale, TranslationDictionary> = {
  en: enDictionary,
  hu: huDictionary,
};

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "hu";
}

export function getDictionary(locale: Locale): TranslationDictionary {
  return DICTIONARIES[locale] ?? enDictionary;
}

export function resolveInitialLocale(params: {
  urlLang?: string | null;
  storedLang?: string | null;
  navigatorLang?: string | null;
}): Locale {
  if (isSupportedLocale(params.urlLang)) return params.urlLang;
  if (isSupportedLocale(params.storedLang)) return params.storedLang;
  if (params.navigatorLang?.toLowerCase().startsWith("hu")) return "hu";
  return "en";
}

export function formatLeadShort(leadHours: number, locale: Locale): string {
  const rounded = Math.round(leadHours);
  if (rounded <= 0) {
    return locale === "hu" ? "Legfr." : "Latest";
  }
  const dUnit = locale === "hu" ? "n" : "d";
  const hUnit = locale === "hu" ? "ó" : "h";

  if (rounded < 24) {
    return `-${rounded}${hUnit}`;
  }
  if (rounded % 24 === 0) {
    const days = rounded / 24;
    return locale === "hu" ? `-${days}${dUnit}` : `D-${days}`;
  }
  const days = Math.floor(rounded / 24);
  const remHours = rounded % 24;
  return `-${days}${dUnit} ${remHours}${hUnit}`;
}

export function formatLeadLabel(leadHours: number, locale: Locale): string {
  const rounded = Math.round(leadHours);
  if (rounded <= 0) {
    return locale === "hu" ? "Legfrissebb (0n)" : "Latest (D-0)";
  }
  if (rounded < 24) {
    return locale === "hu"
      ? `${rounded} órája (-${rounded}ó)`
      : `${rounded} ${rounded === 1 ? "hour" : "hours"} ago (-${rounded}h)`;
  }
  if (rounded % 24 === 0) {
    const days = rounded / 24;
    return locale === "hu"
      ? `${days} napja (-${days}n)`
      : `${days} ${days === 1 ? "day" : "days"} ago (D-${days})`;
  }
  const days = Math.floor(rounded / 24);
  const remHours = rounded % 24;
  return locale === "hu"
    ? `${days}n ${remHours}ó ezelőtt (-${rounded}ó)`
    : `${days}d ${remHours}h ago (-${rounded}h)`;
}

/**
 * Formats a provider ForecastRun's display label in the active UI locale.
 */
export function formatRunLabel(
  run: Pick<ForecastRun, "leadDays" | "label" | "sourceKind" | "issuedAt">,
  locale: Locale
): string {
  if (run.sourceKind === "single_run") {
    return `${run.issuedAt.slice(5, 16).replace("T", " ")} UTC`;
  }
  if (run.sourceKind === "sqlite_snapshot") {
    return `${run.issuedAt.slice(5, 16).replace("T", " ")} UTC`;
  }
  const leadHours = Math.round(run.leadDays * 24);
  const localized = formatLeadLabel(leadHours, locale);
  if (run.sourceKind === "skeleton_demo") {
    return locale === "hu" ? `Demó · ${localized}` : `Demo · ${localized}`;
  }
  return localized;
}

const CLOUD_KEYS = new Set([
  "cloud_cover",
  "cloud_cover_low",
  "cloud_cover_mid",
  "cloud_cover_high",
]);

export function getLocalizedGroupTitle(
  group: MetricChartGroup,
  dict: TranslationDictionary
): string {
  if (group.metrics.length === 1) {
    return dict.metrics[group.primaryMetric].label;
  }
  if (
    group.measurementGroup === "percentage" &&
    group.metrics.every((m) => CLOUD_KEYS.has(m))
  ) {
    return dict.groupTitles.cloud_cover_only;
  }
  return dict.groupTitles[group.measurementGroup];
}
