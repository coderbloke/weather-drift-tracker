import { NextResponse } from "next/server";
import { selectLatestRun } from "@/lib/domain/analytics";
import { DEFAULT_LOCATION, makeLocationKey } from "@/lib/domain/locations";
import { ALL_METRIC_KEYS, getMetricsForGranularity } from "@/lib/domain/metrics";
import type {
  Granularity,
  LocationPoint,
  MetricKey,
  ProviderId,
  WeatherDataPoint,
} from "@/lib/domain/types";
import {
  getProvider,
  isValidProviderId,
} from "@/lib/providers/registry";
import { getSqliteSnapshotStore } from "@/lib/storage/sqlite-store";

export interface LiveMetricCoverage {
  key: MetricKey;
  declared: boolean;
  nonNullCount: number;
  totalPoints: number;
  currentValue: number | null;
  minValue: number | null;
  maxValue: number | null;
}

export interface LiveInspectorResponse {
  location: LocationPoint;
  granularity: Granularity;
  generatedAt: string;
  nowIso: string;
  nowLocalHourIso: string;
  timezone: string;
  latencyMs: number;
  provider: {
    providerId: ProviderId;
    name: string;
    shortName: string;
    color: string;
    description: string;
    supportsInstantHistory: boolean;
    isSkeleton?: boolean;
    status: "ok" | "degraded" | "error";
    warning?: string;
    totalRunsInBundle: number;
    snapshotCount: number;
    supportedMetrics: MetricKey[];
  };
  latestRun: {
    runId: string;
    label: string;
    leadDays: number;
    issuedAt: string;
    sourceKind: string;
    pointCount: number;
  } | null;
  currentPoint: WeatherDataPoint | null;
  points: WeatherDataPoint[];
  metricCoverage: LiveMetricCoverage[];
}

function findCurrentPoint(
  points: WeatherDataPoint[],
  nowIso: string
): WeatherDataPoint | null {
  if (points.length === 0) return null;
  const exact = points.find((p) => p.time === nowIso);
  if (exact) return exact;
  // Find latest point <= nowIso, else first upcoming point
  let lastPast: WeatherDataPoint | null = null;
  for (const pt of points) {
    if (pt.time <= nowIso) {
      lastPast = pt;
    } else {
      return lastPast ?? pt;
    }
  }
  return lastPast ?? points[0];
}

function formatNowInTimezone(timezone?: string): string {
  const now = new Date();
  if (!timezone) return `${now.toISOString().slice(0, 13)}:00`;
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
    const parts = formatter.formatToParts(now);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "00";
    const hour = get("hour") === "24" ? "00" : get("hour");
    return `${get("year")}-${get("month")}-${get("day")}T${hour}:00`;
  } catch {
    return `${now.toISOString().slice(0, 13)}:00`;
  }
}

export async function GET(request: Request) {
  const startedAt = performance.now();
  const { searchParams } = new URL(request.url);

  const rawLat = searchParams.get("lat");
  const rawLon = searchParams.get("lon");
  const lat = rawLat !== null ? Number(rawLat) : DEFAULT_LOCATION.latitude;
  const lon = rawLon !== null ? Number(rawLon) : DEFAULT_LOCATION.longitude;

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return NextResponse.json(
      { error: "Invalid latitude or longitude coordinates." },
      { status: 400 }
    );
  }

  const granularity: Granularity =
    searchParams.get("granularity") === "daily" ? "daily" : "hourly";

  const rawSource = (searchParams.get("source") ?? "open_meteo_best").trim();
  const providerId: ProviderId = isValidProviderId(rawSource)
    ? rawSource
    : "open_meteo_best";

  const isInHungary = lat >= 45.7 && lat <= 48.6 && lon >= 16.0 && lon <= 23.0;
  const resolvedTz =
    searchParams.get("tz")?.trim() ||
    (isInHungary
      ? "Europe/Budapest"
      : rawLat === null
        ? DEFAULT_LOCATION.timezone
        : undefined);

  const location: LocationPoint = {
    id: makeLocationKey(lat, lon),
    name:
      searchParams.get("name")?.trim() ||
      (rawLat === null
        ? DEFAULT_LOCATION.name
        : `${lat.toFixed(2)}, ${lon.toFixed(2)}`),
    country: searchParams.get("country")?.trim() || undefined,
    admin1: searchParams.get("admin1")?.trim() || undefined,
    latitude: lat,
    longitude: lon,
    timezone: resolvedTz,
  };

  try {
    const provider = getProvider(providerId);
    const snapshotStore = getSqliteSnapshotStore();
    const nowLocalHourIso = formatNowInTimezone(location.timezone);

    const bundle = await provider.fetchTimeline({
      location,
      granularity,
      pastDays: 1,
      forecastDays: 10,
      hourlyDayOffset: 0,
      nowLocalIso: nowLocalHourIso,
      rulerSpanHours: 24,
      rulerStep: "1d",
      snapshotStore,
    });

    const latestRun = selectLatestRun(bundle.runs);
    const allPoints = latestRun?.points ?? [];
    const nowIso =
      granularity === "daily" ? nowLocalHourIso.slice(0, 10) : nowLocalHourIso;
    const currentPoint = findCurrentPoint(allPoints, nowIso);

    // Observation-only streams (e.g., hungaromet_odp) end at or before now: show full recent history.
    // Forecast streams include the active slot at the front (e.g., 6-hourly hungaromet slots).
    const isObservationOnly =
      allPoints.length > 0 && allPoints[allPoints.length - 1].time <= nowIso;
    let displayPoints: WeatherDataPoint[];
    if (isObservationOnly) {
      displayPoints = allPoints;
    } else {
      const livePoints = allPoints.filter((p) => p.time >= nowIso);
      if (livePoints.length === 0) {
        displayPoints = allPoints;
      } else if (
        currentPoint &&
        !livePoints.some((p) => p.time === currentPoint.time)
      ) {
        displayPoints = [currentPoint, ...livePoints];
      } else {
        displayPoints = livePoints;
      }
    }

    const declaredSet = new Set(bundle.supportedMetrics);
    const granularityMetricKeys = new Set(
      getMetricsForGranularity(granularity).map((m) => m.key)
    );

    const metricCoverage: LiveMetricCoverage[] = ALL_METRIC_KEYS.filter((k) =>
      granularityMetricKeys.has(k)
    ).map((key) => {
      let nonNullCount = 0;
      let minValue: number | null = null;
      let maxValue: number | null = null;
      for (const pt of displayPoints) {
        const val = pt.values[key];
        if (typeof val === "number" && !Number.isNaN(val)) {
          nonNullCount++;
          if (minValue === null || val < minValue) minValue = val;
          if (maxValue === null || val > maxValue) maxValue = val;
        }
      }
      const rawCurrent = currentPoint?.values[key];
      return {
        key,
        declared: declaredSet.has(key),
        nonNullCount,
        totalPoints: displayPoints.length,
        currentValue:
          typeof rawCurrent === "number" && !Number.isNaN(rawCurrent)
            ? rawCurrent
            : null,
        minValue,
        maxValue,
      };
    });

    const latencyMs = Math.round(performance.now() - startedAt);

    const response: LiveInspectorResponse = {
      location: {
        ...location,
        timezone: location.timezone || "UTC",
      },
      granularity,
      generatedAt: new Date().toISOString(),
      nowIso,
      nowLocalHourIso,
      timezone: location.timezone || "UTC",
      latencyMs,
      provider: {
        providerId: bundle.providerId,
        name: bundle.name,
        shortName: bundle.shortName,
        color: bundle.color,
        description: bundle.description,
        supportsInstantHistory: bundle.supportsInstantHistory,
        isSkeleton: bundle.isSkeleton,
        status: bundle.status,
        warning: bundle.warning,
        totalRunsInBundle: bundle.runs.length,
        snapshotCount: bundle.snapshotCount,
        supportedMetrics: bundle.supportedMetrics,
      },
      latestRun: latestRun
        ? {
            runId: latestRun.runId,
            label: latestRun.label,
            leadDays: latestRun.leadDays,
            issuedAt: latestRun.issuedAt,
            sourceKind: latestRun.sourceKind,
            pointCount: latestRun.points.length,
          }
        : null,
      currentPoint,
      points: displayPoints,
      metricCoverage,
    };

    return NextResponse.json(response, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to query live provider data.",
      },
      { status: 500 }
    );
  }
}
