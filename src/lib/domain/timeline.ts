import type { Granularity, RulerMode } from "./types";

export interface TimelineWindowConfig {
  granularity: Granularity;
  /** Units (days or hours) shown before the cursor. */
  beforeCursor: number;
  /** Units (days or hours) shown after the cursor. */
  afterCursor: number;
}

export interface TimelineLimits {
  minBefore: number;
  maxBefore: number;
  minAfter: number;
  maxAfter: number;
  step: number;
  unitShort: string;
  unitLabel: string;
  beforePresets: number[];
  afterPresets: number[];
}

export const TIMELINE_LIMITS: Record<Granularity, TimelineLimits> = {
  daily: {
    minBefore: 0,
    maxBefore: 21,
    minAfter: 1,
    maxAfter: 15,
    step: 1,
    unitShort: "d",
    unitLabel: "days",
    beforePresets: [0, 2, 4, 7, 14],
    afterPresets: [3, 5, 7, 10, 14],
  },
  hourly: {
    minBefore: 0,
    maxBefore: 168,
    minAfter: 6,
    maxAfter: 240,
    step: 6,
    unitShort: "h",
    unitLabel: "hours",
    beforePresets: [0, 12, 24, 48, 72, 120],
    afterPresets: [24, 48, 72, 120, 168],
  },
};

export const DEFAULT_TIMELINE_WINDOW: Record<
  Granularity,
  { before: number; after: number }
> = {
  daily: { before: 4, after: 10 },
  hourly: { before: 24, after: 48 },
};

export function clampDurationBefore(
  value: number,
  granularity: Granularity
): number {
  const limits = TIMELINE_LIMITS[granularity];
  if (!Number.isFinite(value)) return DEFAULT_TIMELINE_WINDOW[granularity].before;
  return Math.max(limits.minBefore, Math.min(limits.maxBefore, Math.round(value)));
}

export function clampDurationAfter(
  value: number,
  granularity: Granularity
): number {
  const limits = TIMELINE_LIMITS[granularity];
  if (!Number.isFinite(value)) return DEFAULT_TIMELINE_WINDOW[granularity].after;
  return Math.max(limits.minAfter, Math.min(limits.maxAfter, Math.round(value)));
}

/**
 * Shifts a daily ("YYYY-MM-DD") or hourly ("YYYY-MM-DDTHH:00") ISO timestamp
 * by `deltaUnits` days or hours using pure UTC calendar arithmetic so local
 * timezone strings stay aligned without browser-timezone drift.
 */
export function shiftIsoTimestamp(
  iso: string,
  deltaUnits: number,
  granularity: Granularity
): string {
  if (granularity === "daily") {
    const baseMs = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(baseMs)) return iso;
    const shifted = new Date(baseMs + Math.round(deltaUnits) * 24 * 3600 * 1000);
    return shifted.toISOString().slice(0, 10);
  }
  const normalized = iso.length >= 16 ? iso.slice(0, 16) : `${iso.slice(0, 10)}T00:00`;
  const baseMs = Date.parse(`${normalized}:00Z`);
  if (Number.isNaN(baseMs)) return iso;
  const shifted = new Date(baseMs + Math.round(deltaUnits) * 3600 * 1000);
  return `${shifted.toISOString().slice(0, 13)}:00`;
}

/**
 * Computes the active cursor timestamp for a given ruler mode and scrubbed lead time.
 * - "fixed_now": cursor stays pinned on `nowIso`.
 * - "as_of_cursor": cursor shifts back by `scrubLeadDays` (in days or hours) so the
 *   chart shows what the forecast looked like on that earlier day/hour.
 */
export function resolveCursorIso(
  nowIso: string,
  granularity: Granularity,
  rulerMode: RulerMode,
  scrubLeadDays: number
): string {
  const baseIso =
    granularity === "daily" ? nowIso.slice(0, 10) : `${nowIso.slice(0, 13)}:00`;

  if (rulerMode === "fixed_now" || scrubLeadDays <= 0) {
    return baseIso;
  }

  const deltaUnits =
    granularity === "daily"
      ? -Math.round(scrubLeadDays)
      : -Math.round(scrubLeadDays * 24);

  return shiftIsoTimestamp(baseIso, deltaUnits, granularity);
}

export interface VisibleTimelineResult {
  /** Ordered canonical ISO timestamps spanning [cursor - before .. cursor + after]. */
  times: string[];
  /** Active cursor ISO timestamp (always present in `times`). */
  cursorIso: string;
  /** Canonical real-world now ISO timestamp formatted for the granularity. */
  realNowIso: string;
  /** Whether realNowIso falls inside `times` and differs from `cursorIso`. */
  showRealNowMarker: boolean;
}

/**
 * Generates an evenly spaced canonical timeline centered around the active cursor.
 * Generating the exact grid guarantees the cursor stays at the exact same horizontal
 * fraction of the chart in "as_of_cursor" mode even if edge timestamps lack data.
 */
export function buildVisibleTimeline(params: {
  nowIso: string;
  granularity: Granularity;
  beforeCursor: number;
  afterCursor: number;
  rulerMode: RulerMode;
  scrubLeadDays: number;
}): VisibleTimelineResult {
  const before = clampDurationBefore(params.beforeCursor, params.granularity);
  const after = clampDurationAfter(params.afterCursor, params.granularity);
  const realNowIso =
    params.granularity === "daily"
      ? params.nowIso.slice(0, 10)
      : `${params.nowIso.slice(0, 13)}:00`;

  const cursorIso = resolveCursorIso(
    realNowIso,
    params.granularity,
    params.rulerMode,
    params.scrubLeadDays
  );

  const times: string[] = [];
  for (let offset = -before; offset <= after; offset++) {
    times.push(shiftIsoTimestamp(cursorIso, offset, params.granularity));
  }

  const showRealNowMarker =
    params.rulerMode === "as_of_cursor" &&
    realNowIso !== cursorIso &&
    times.includes(realNowIso);

  return {
    times,
    cursorIso,
    realNowIso,
    showRealNowMarker,
  };
}

/**
 * Computes how many past days and forecast days to fetch from upstream providers
 * so both "fixed_now" and "as_of_cursor" modes (up to D-7) scrub smoothly on the client
 * without triggering refetches on every slider movement.
 */
export function computeFetchDays(
  granularity: Granularity,
  beforeCursor: number,
  afterCursor: number,
  maxLeadDays = 7
): { pastDays: number; forecastDays: number } {
  const before = clampDurationBefore(beforeCursor, granularity);
  const after = clampDurationAfter(afterCursor, granularity);

  if (granularity === "daily") {
    // Include maxLeadDays buffer so scrubbing back to D-7 in as_of_cursor mode has full history.
    const pastDays = Math.min(30, Math.max(11, before + maxLeadDays + 1));
    // Open-Meteo forecast_days includes today as day 1, so after + 1 covers `after` future days.
    const forecastDays = Math.min(16, Math.max(11, after + 1));
    return { pastDays, forecastDays };
  }

  const beforeDays = Math.ceil(before / 24);
  const afterDays = Math.ceil(after / 24);
  const pastDays = Math.min(30, Math.max(9, beforeDays + maxLeadDays + 1));
  const forecastDays = Math.min(16, Math.max(4, afterDays + 2));
  return { pastDays, forecastDays };
}

export function formatTimelineSummary(
  granularity: Granularity,
  beforeCursor: number,
  afterCursor: number
): string {
  const unit = granularity === "daily" ? "d" : "h";
  const label = granularity === "daily" ? "Days" : "Hours";
  return `${label} · -${beforeCursor}${unit} / +${afterCursor}${unit}`;
}
