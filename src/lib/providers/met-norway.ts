import { makeLocationKey } from "@/lib/domain/locations";
import type {
  ForecastRun,
  LocationPoint,
  MetricKey,
  ProviderBundle,
  ProviderMetadata,
  WeatherDataPoint,
} from "@/lib/domain/types";
import type { SnapshotStore } from "@/lib/storage/types";
import { aggregateHourlyToDaily, sliceHourlyRange } from "./aggregate";
import type { ProviderFetchParams, WeatherProvider } from "./types";

const MET_NORWAY_ENDPOINT =
  "https://api.met.no/weatherapi/locationforecast/2.0/complete";

const USER_AGENT =
  process.env.MET_NORWAY_USER_AGENT ??
  "WeatherDriftTracker/0.1 (https://github.com/coderbloke/weather-drift-tracker)";

const MET_SUPPORTED_HOURLY: MetricKey[] = [
  "temperature_2m",
  "dew_point_2m",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "relative_humidity_2m",
  "cloud_cover",
  "cloud_cover_low",
  "cloud_cover_mid",
  "cloud_cover_high",
  "surface_pressure",
  "uv_index",
];

const MET_SUPPORTED_DAILY: MetricKey[] = [
  "temperature_2m_max",
  "temperature_2m_min",
  "temperature_2m",
  "dew_point_2m",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "relative_humidity_2m",
  "cloud_cover",
  "surface_pressure",
  "uv_index",
];

export interface MetNorwayRawResponse {
  properties?: {
    meta?: {
      updated_at?: string;
    };
    timeseries?: Array<{
      time: string;
      data?: {
        instant?: {
          details?: Record<string, number>;
        };
        next_1_hours?: {
          details?: Record<string, number>;
        };
        next_6_hours?: {
          details?: Record<string, number>;
        };
      };
    }>;
  };
}

interface MetCacheEntry {
  expiresAt: number;
  issuedAt: string;
  hourlyPoints: WeatherDataPoint[];
  dailyPoints: WeatherDataPoint[];
}

const MET_CACHE_TTL_MS = 10 * 60 * 1000;
const metCache = new Map<string, MetCacheEntry>();

function toLocalHourIso(utcIso: string, timezone: string): string {
  const dt = new Date(utcIso);
  if (Number.isNaN(dt.getTime())) return utcIso.slice(0, 13) + ":00";

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
    const parts = formatter.formatToParts(dt);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "00";
    const hour = get("hour") === "24" ? "00" : get("hour");
    return `${get("year")}-${get("month")}-${get("day")}T${hour}:00`;
  } catch {
    return dt.toISOString().slice(0, 13) + ":00";
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function normalizeMetNorwayResponse(
  raw: MetNorwayRawResponse,
  timezone = "UTC"
): { issuedAt: string; hourlyPoints: WeatherDataPoint[]; dailyPoints: WeatherDataPoint[] } {
  const issuedAt =
    raw.properties?.meta?.updated_at ?? new Date().toISOString();
  const series = raw.properties?.timeseries ?? [];

  const hourlyByTime = new Map<string, WeatherDataPoint>();

  for (const entry of series) {
    const localHour = toLocalHourIso(entry.time, timezone);
    const inst = entry.data?.instant?.details ?? {};
    const next1 = entry.data?.next_1_hours?.details;
    const next6 = entry.data?.next_6_hours?.details;

    const precip =
      typeof next1?.precipitation_amount === "number"
        ? next1.precipitation_amount
        : typeof next6?.precipitation_amount === "number"
          ? round2(next6.precipitation_amount / 6)
          : null;

    const precipProb =
      typeof next1?.probability_of_precipitation === "number"
        ? next1.probability_of_precipitation
        : typeof next6?.probability_of_precipitation === "number"
          ? next6.probability_of_precipitation
          : null;

    const values: Partial<Record<MetricKey, number | null>> = {
      temperature_2m:
        typeof inst.air_temperature === "number" ? inst.air_temperature : null,
      dew_point_2m:
        typeof inst.dew_point_temperature === "number"
          ? inst.dew_point_temperature
          : null,
      precipitation: precip,
      precipitation_probability: precipProb,
      // MET Norway wind speeds are in m/s; normalize to km/h
      wind_speed_10m:
        typeof inst.wind_speed === "number"
          ? round2(inst.wind_speed * 3.6)
          : null,
      wind_gusts_10m:
        typeof inst.wind_speed_of_gust === "number"
          ? round2(inst.wind_speed_of_gust * 3.6)
          : null,
      wind_direction_10m:
        typeof inst.wind_from_direction === "number"
          ? inst.wind_from_direction
          : null,
      relative_humidity_2m:
        typeof inst.relative_humidity === "number"
          ? inst.relative_humidity
          : null,
      cloud_cover:
        typeof inst.cloud_area_fraction === "number"
          ? inst.cloud_area_fraction
          : null,
      cloud_cover_low:
        typeof inst.cloud_area_fraction_low === "number"
          ? inst.cloud_area_fraction_low
          : null,
      cloud_cover_mid:
        typeof inst.cloud_area_fraction_medium === "number"
          ? inst.cloud_area_fraction_medium
          : null,
      cloud_cover_high:
        typeof inst.cloud_area_fraction_high === "number"
          ? inst.cloud_area_fraction_high
          : null,
      surface_pressure:
        typeof inst.air_pressure_at_sea_level === "number"
          ? inst.air_pressure_at_sea_level
          : null,
      uv_index:
        typeof inst.ultraviolet_index_clear_sky === "number"
          ? inst.ultraviolet_index_clear_sky
          : null,
    };

    hourlyByTime.set(localHour, {
      time: localHour,
      values,
    });
  }

  const hourlyPoints = Array.from(hourlyByTime.values()).sort((a, b) =>
    a.time.localeCompare(b.time)
  );
  const dailyPoints = aggregateHourlyToDaily(hourlyPoints);

  return { issuedAt, hourlyPoints, dailyPoints };
}

export async function fetchAndRecordMetNorwaySnapshot(
  location: LocationPoint,
  snapshotStore: SnapshotStore,
  timezone = "UTC"
): Promise<MetCacheEntry> {
  const locationKey = makeLocationKey(location.latitude, location.longitude);
  const cacheKey = `${locationKey}|${timezone}`;
  const cached = metCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const url = new URL(MET_NORWAY_ENDPOINT);
  url.searchParams.set("lat", location.latitude.toFixed(4));
  url.searchParams.set("lon", location.longitude.toFixed(4));

  const res = await fetch(url.toString(), {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`MET Norway HTTP ${res.status}`);
  }

  const raw = (await res.json()) as MetNorwayRawResponse;
  const normalized = normalizeMetNorwayResponse(raw, timezone);

  // Persist both hourly & daily snapshots to SQLite (deduped by issuedAt)
  snapshotStore.saveSnapshot({
    locationKey,
    providerId: "met_norway",
    granularity: "hourly",
    issuedAt: normalized.issuedAt,
    points: normalized.hourlyPoints,
  });

  snapshotStore.saveSnapshot({
    locationKey,
    providerId: "met_norway",
    granularity: "daily",
    issuedAt: normalized.issuedAt,
    points: normalized.dailyPoints,
  });

  const entry: MetCacheEntry = {
    expiresAt: Date.now() + MET_CACHE_TTL_MS,
    ...normalized,
  };
  metCache.set(cacheKey, entry);
  return entry;
}

export const metNorwayProvider: WeatherProvider = {
  metadata: {
    providerId: "met_norway",
    name: "MET Norway (Yr.no)",
    shortName: "MET Norway",
    color: "#2563eb",
    description:
      "Norwegian Meteorological Institute Locationforecast 2.0. Live runs are automatically recorded into your local SQLite snapshot store over time.",
    supportsInstantHistory: false,
    supportedMetrics: {
      daily: MET_SUPPORTED_DAILY,
      hourly: MET_SUPPORTED_HOURLY,
    },
  } satisfies ProviderMetadata,

  async fetchTimeline(params: ProviderFetchParams): Promise<ProviderBundle> {
    const locationKey = makeLocationKey(
      params.location.latitude,
      params.location.longitude
    );
    const timezone = params.location.timezone || "UTC";
    const meta = this.metadata;

    try {
      const liveEntry = await fetchAndRecordMetNorwaySnapshot(
        params.location,
        params.snapshotStore,
        timezone
      );

      const storedRuns = params.snapshotStore.listRuns(
        locationKey,
        "met_norway",
        params.granularity,
        120
      );

      const runs: ForecastRun[] = storedRuns.map((run, idx) => {
        const isLatest = idx === storedRuns.length - 1;
        return {
          ...run,
          leadDays: isLatest ? 0 : run.leadDays,
          label: isLatest
            ? `Latest (${liveEntry.issuedAt.slice(5, 16).replace("T", " ")} UTC)`
            : run.label,
          sourceKind: isLatest ? "live" : "sqlite_snapshot",
          points:
            params.granularity === "hourly"
              ? sliceHourlyRange(
                  run.points,
                  params.nowLocalIso,
                  params.pastDays,
                  params.forecastDays
                )
              : run.points,
        };
      });

      const snapshotCount = params.snapshotStore.countSnapshots(
        locationKey,
        "met_norway"
      );

      return {
        providerId: meta.providerId,
        name: meta.name,
        shortName: meta.shortName,
        color: meta.color,
        description: meta.description,
        supportsInstantHistory: false,
        supportedMetrics: meta.supportedMetrics[params.granularity],
        runs,
        snapshotCount,
        status: "ok",
        warning:
          runs.length <= 1
            ? "First MET Norway snapshot captured in SQLite. Additional historical runs will accumulate as snapshots are polled over time."
            : undefined,
      };
    } catch (err) {
      // Fall back to any previously recorded SQLite snapshots if live API fails
      const storedRuns = params.snapshotStore.listRuns(
        locationKey,
        "met_norway",
        params.granularity,
        24
      );
      return {
        providerId: meta.providerId,
        name: meta.name,
        shortName: meta.shortName,
        color: meta.color,
        description: meta.description,
        supportsInstantHistory: false,
        supportedMetrics: meta.supportedMetrics[params.granularity],
        runs: storedRuns,
        snapshotCount: storedRuns.length,
        status: storedRuns.length > 0 ? "degraded" : "error",
        warning:
          err instanceof Error
            ? `MET Norway live fetch failed (${err.message}). Showing ${storedRuns.length} cached SQLite snapshot(s).`
            : "MET Norway live fetch failed.",
      };
    }
  },
};
