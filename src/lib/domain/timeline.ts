import type { Granularity, RulerMode, RulerStep } from "./types";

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

export interface RulerSpanLimits {
  min: number;
  max: number;
  step: number;
  defaultSpan: number;
  presets: number[];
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

/**
 * Configurable ruler lookback timespan limits:
 * - daily forecasts: expressed in days (1..30 days, default 7d)
 * - hourly forecasts: expressed in hours (6..336 hours = up to 14 days, default 168h = 7d)
 */
export const RULER_SPAN_LIMITS: Record<Granularity, RulerSpanLimits> = {
  daily: {
    min: 1,
    max: 30,
    step: 1,
    defaultSpan: 7,
    presets: [3, 5, 7, 10, 14, 21, 30],
  },
  hourly: {
    min: 6,
    max: 336,
    step: 6,
    defaultSpan: 168,
    presets: [24, 48, 72, 120, 168, 240, 336],
  },
};

/**
 * Available ruler step timebases for BOTH daily and hourly forecasts:
 * - 1h: Hourly sliding (MET Norway SQLite snapshots, regional models, Custom DB, or active cycle per hour)
 * - 3h: 3-hourly archive cadence (Open-Meteo Single Runs max cadence, regional models)
 * - 6h: 6-hourly global NWP cycles (ECMWF IFS, NOAA GFS, DWD ICON: 00/06/12/18 UTC)
 * - 12h: 12-hourly synoptic cycles (00/12 UTC)
 * - 1d: Classic daily steps (D-0, D-1, D-2, ...)
 */
export const RULER_STEP_OPTIONS: RulerStep[] = ["1h", "3h", "6h", "12h", "1d"];

export const RULER_STEP_HOURS: Record<RulerStep, number> = {
  "1h": 1,
  "3h": 3,
  "6h": 6,
  "12h": 12,
  "1d": 24,
};

export const DEFAULT_RULER_STEP: Record<Granularity, RulerStep> = {
  daily: "1d",
  hourly: "6h",
};

export function isValidRulerStep(v: string | null | undefined): v is RulerStep {
  return Boolean(v && (RULER_STEP_OPTIONS as string[]).includes(v));
}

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

export function clampRulerSpan(value: number, granularity: Granularity): number {
  const limits = RULER_SPAN_LIMITS[granularity];
  if (!Number.isFinite(value)) return limits.defaultSpan;
  return Math.max(limits.min, Math.min(limits.max, Math.round(value)));
}

/**
 * Converts a granularity's ruler span (days in daily mode, hours in hourly mode)
 * to total lookback hours.
 */
export function getRulerSpanHours(
  spanValue: number,
  granularity: Granularity
): number {
  const clamped = clampRulerSpan(spanValue, granularity);
  return granularity === "daily" ? clamped * 24 : clamped;
}

export interface GeneratedRulerStop {
  /** Exact lead time in hours before now (0 = Latest). */
  leadHours: number;
  /** Exact lead time in fractional days (leadHours / 24). */
  leadDays: number;
  /** Approximate UTC ISO timestamp represented by this ruler position. */
  targetIssuedAt: string;
}

/**
 * Builds the ordered list of ruler slider stops from oldest (-spanHours) to newest (0)
 * using the user's chosen `rulerStep` ("1h" | "3h" | "6h" | "12h" | "1d").
 * Always guarantees 0 (Latest) is the rightmost stop.
 */
export function buildRulerStops(params: {
  spanHours: number;
  step: RulerStep;
  referenceNowIso?: string;
}): GeneratedRulerStop[] {
  const stepHours = RULER_STEP_HOURS[params.step] ?? 24;
  const maxHours = Math.max(stepHours, Math.round(params.spanHours));
  const refMs = params.referenceNowIso
    ? Date.parse(params.referenceNowIso)
    : Date.now();
  const baseMs = Number.isNaN(refMs) ? Date.now() : refMs;

  // Align oldest stop to a clean multiple of stepHours so 0 is always hit exactly
  const stepCount = Math.max(1, Math.floor(maxHours / stepHours));
  const stops: GeneratedRulerStop[] = [];

  for (let i = stepCount; i >= 0; i--) {
    const leadHours = i * stepHours;
    stops.push({
      leadHours,
      leadDays: Math.round((leadHours / 24) * 10000) / 10000,
      targetIssuedAt: new Date(baseMs - leadHours * 3600 * 1000).toISOString(),
    });
  }

  return stops;
}

/**
 * Selects evenly spaced tick indices along a potentially dense ruler track
 * (e.g. 168 hourly stops) so clickable tick labels stay clean and uncluttered.
 */
export function selectTickIndices(totalStops: number, maxTicks = 9): number[] {
  if (totalStops <= 0) return [];
  if (totalStops <= maxTicks) {
    return Array.from({ length: totalStops }, (_, i) => i);
  }
  const indices = new Set<number>();
  const intervals = maxTicks - 1;
  for (let i = 0; i <= intervals; i++) {
    indices.add(Math.round((i * (totalStops - 1)) / intervals));
  }
  return Array.from(indices).sort((a, b) => a - b);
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

  if (granularity === "daily") {
    // When sliding per hour in daily mode, shift cursor day accurately from local now hour if available
    if (nowIso.length >= 16) {
      const shiftedHour = shiftIsoTimestamp(
        nowIso,
        -Math.round(scrubLeadDays * 24),
        "hourly"
      );
      return shiftedHour.slice(0, 10);
    }
    return shiftIsoTimestamp(baseIso, -Math.round(scrubLeadDays), "daily");
  }

  return shiftIsoTimestamp(baseIso, -Math.round(scrubLeadDays * 24), "hourly");
}

export interface VisibleTimelineResult {
  /** Ordered canonical ISO timestamps spanning [cursor - before .. cursor + after]. */
  times: string[];
  /** Active cursor ISO timestamp (always present in `times`). */
  cursorIso: string;
  /** Exact cursor hour ISO ("YYYY-MM-DDTHH:00") for readout even in daily mode. */
  cursorHourIso: string;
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
  nowLocalHourIso?: string;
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

  const baseHourIso =
    params.nowLocalHourIso && params.nowLocalHourIso.length >= 16
      ? `${params.nowLocalHourIso.slice(0, 13)}:00`
      : params.nowIso.length >= 16
        ? `${params.nowIso.slice(0, 13)}:00`
        : `${realNowIso.slice(0, 10)}T12:00`;

  const cursorIso = resolveCursorIso(
    params.nowLocalHourIso && params.granularity === "daily"
      ? params.nowLocalHourIso
      : realNowIso,
    params.granularity,
    params.rulerMode,
    params.scrubLeadDays
  );

  const cursorHourIso =
    params.rulerMode === "as_of_cursor" && params.scrubLeadDays > 0
      ? shiftIsoTimestamp(
          baseHourIso,
          -Math.round(params.scrubLeadDays * 24),
          "hourly"
        )
      : baseHourIso;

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
    cursorHourIso,
    realNowIso,
    showRealNowMarker,
  };
}

/**
 * Computes how many past days and forecast days to fetch from upstream providers
 * so both "fixed_now" and "as_of_cursor" modes scrub smoothly across the full
 * configured ruler span without triggering refetches on slider movement.
 */
export function computeFetchDays(
  granularity: Granularity,
  beforeCursor: number,
  afterCursor: number,
  rulerSpanDays = 7
): { pastDays: number; forecastDays: number } {
  const before = clampDurationBefore(beforeCursor, granularity);
  const after = clampDurationAfter(afterCursor, granularity);
  const leadBuffer = Math.max(7, Math.ceil(rulerSpanDays));

  if (granularity === "daily") {
    const pastDays = Math.min(45, Math.max(11, before + leadBuffer + 1));
    const forecastDays = Math.min(16, Math.max(11, after + 1));
    return { pastDays, forecastDays };
  }

  const beforeDays = Math.ceil(before / 24);
  const afterDays = Math.ceil(after / 24);
  const pastDays = Math.min(45, Math.max(9, beforeDays + leadBuffer + 1));
  const forecastDays = Math.min(16, Math.max(4, afterDays + 2));
  return { pastDays, forecastDays };
}

export function formatTimelineSummary(
  granularity: Granularity,
  beforeCursor: number,
  afterCursor: number,
  labels?: { days: string; hours: string; dayShort: string; hourShort: string }
): string {
  const unit =
    granularity === "daily"
      ? (labels?.dayShort ?? "d")
      : (labels?.hourShort ?? "h");
  const label =
    granularity === "daily"
      ? (labels?.days ?? "Days")
      : (labels?.hours ?? "Hours");
  return `${label} · -${beforeCursor}${unit} / +${afterCursor}${unit}`;
}
