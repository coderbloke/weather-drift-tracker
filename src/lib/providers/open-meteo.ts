import { makeLocationKey } from "@/lib/domain/locations";
import type {
  ForecastRun,
  Granularity,
  LocationPoint,
  MetricKey,
  ProviderBundle,
  ProviderId,
  ProviderMetadata,
  WeatherDataPoint,
} from "@/lib/domain/types";
import { aggregateHourlyToDaily, sliceHourlyRange } from "./aggregate";
import type { ProviderFetchParams, WeatherProvider } from "./types";

const PREVIOUS_RUNS_ENDPOINT = "https://previous-runs-api.open-meteo.com/v1/forecast";
const SINGLE_RUNS_ENDPOINT = "https://single-runs-api.open-meteo.com/v1/forecast";

const LEAD_DAYS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

const BATCH_A_METRICS: MetricKey[] = [
  "temperature_2m",
  "apparent_temperature",
  "dew_point_2m",
  "precipitation",
  "rain",
  "snowfall",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
];

const BATCH_B_METRICS: MetricKey[] = [
  "relative_humidity_2m",
  "cloud_cover",
  "cloud_cover_low",
  "cloud_cover_mid",
  "cloud_cover_high",
  "surface_pressure",
  "visibility",
  "uv_index",
  "shortwave_radiation",
];

const ALL_HOURLY_METRICS: MetricKey[] = [...BATCH_A_METRICS, ...BATCH_B_METRICS];

const ALL_DAILY_METRICS: MetricKey[] = [
  "temperature_2m_max",
  "temperature_2m_min",
  "temperature_2m",
  "apparent_temperature",
  "dew_point_2m",
  "precipitation",
  "precipitation_probability",
  "rain",
  "snowfall",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "relative_humidity_2m",
  "cloud_cover",
  "surface_pressure",
  "uv_index",
  "shortwave_radiation",
];

interface OpenMeteoModelConfig {
  providerId: ProviderId;
  apiModel: string;
  name: string;
  shortName: string;
  color: string;
  description: string;
  supportedHourly: MetricKey[];
  supportedDaily: MetricKey[];
}

export const OPEN_METEO_MODELS: OpenMeteoModelConfig[] = [
  {
    providerId: "open_meteo_best",
    apiModel: "best_match",
    name: "Open-Meteo Best Match",
    shortName: "Best Match",
    color: "#0284c7",
    description:
      "Seamless blend of the highest-resolution regional and global NWP models with instant D-7 previous runs and archived 3h/6h single runs.",
    supportedHourly: ALL_HOURLY_METRICS,
    supportedDaily: ALL_DAILY_METRICS,
  },
  {
    providerId: "open_meteo_ecmwf",
    apiModel: "ecmwf_ifs025",
    name: "ECMWF IFS 0.25°",
    shortName: "ECMWF",
    color: "#0d9488",
    description:
      "European Centre for Medium-Range Weather Forecasts global IFS model with instant D-7 previous runs and 6-hourly archived single runs.",
    supportedHourly: ALL_HOURLY_METRICS.filter(
      (m) => m !== "visibility" && m !== "uv_index"
    ),
    supportedDaily: ALL_DAILY_METRICS.filter((m) => m !== "uv_index"),
  },
  {
    providerId: "open_meteo_gfs",
    apiModel: "gfs_seamless",
    name: "NOAA GFS Seamless",
    shortName: "GFS",
    color: "#ea580c",
    description:
      "US NOAA Global Forecast System seamless blend with instant D-7 previous runs and 6-hourly archived single runs.",
    supportedHourly: ALL_HOURLY_METRICS,
    supportedDaily: ALL_DAILY_METRICS,
  },
  {
    providerId: "open_meteo_icon",
    apiModel: "icon_seamless",
    name: "DWD ICON Seamless",
    shortName: "ICON",
    color: "#d97706",
    description:
      "German Weather Service (DWD) ICON seamless model with instant D-5 previous runs and 6-hourly archived single runs.",
    supportedHourly: ALL_HOURLY_METRICS.filter(
      (m) => m !== "visibility" && m !== "uv_index"
    ),
    supportedDaily: ALL_DAILY_METRICS.filter((m) => m !== "uv_index"),
  },
];

interface OpenMeteoRawResponse {
  latitude: number;
  longitude: number;
  utc_offset_seconds: number;
  timezone: string;
  hourly?: {
    time: string[];
    [variable: string]: Array<number | string | null>;
  };
  error?: boolean;
  reason?: string;
}

interface CachedModelPayload {
  expiresAt: number;
  timezone: string;
  utcOffsetSeconds: number;
  nowLocalIso: string;
  hourlyRuns: ForecastRun[];
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const SINGLE_RUN_CACHE_TTL_MS = 30 * 60 * 1000;
const modelCache = new Map<string, CachedModelPayload>();
const singleRunCache = new Map<string, { expiresAt: number; run: ForecastRun | null }>();

function formatLocalNowIso(utcOffsetSeconds: number): string {
  const localDate = new Date(Date.now() + utcOffsetSeconds * 1000);
  return localDate.toISOString().slice(0, 13) + ":00";
}

function expandMetricVariables(metrics: MetricKey[]): string {
  const vars: string[] = [];
  for (const metric of metrics) {
    for (const lead of LEAD_DAYS) {
      vars.push(lead === 0 ? metric : `${metric}_previous_day${lead}`);
    }
  }
  return vars.join(",");
}

/**
 * Selects up to 8 archived UTC model initialization timestamps for Open-Meteo's
 * Single Runs API when the user requests sub-daily stepping (1h/3h/6h/12h) or
 * a ruler lookback span beyond 7 days.
 */
function buildSingleRunTimestamps(
  apiModel: string,
  rulerSpanHours: number,
  rulerStep: string,
  nowMs = Date.now()
): string[] {
  const wantSubDaily = rulerStep !== "1d";
  const wantExtendedDays = rulerSpanHours > 168;
  if (!wantSubDaily && !wantExtendedDays) return [];

  // Global models archive every 6h (00/06/12/18 UTC); best_match archives every 3h.
  // Models require ~6h distribution latency after UTC init time.
  const cycleHours =
    apiModel === "best_match" && (rulerStep === "1h" || rulerStep === "3h")
      ? 3
      : 6;
  const latestSafeMs = nowMs - 6 * 3600 * 1000;
  const cycleMs = cycleHours * 3600 * 1000;
  const anchorMs = Math.floor(latestSafeMs / cycleMs) * cycleMs;

  const chosen = new Set<string>();

  if (wantSubDaily) {
    // Capture recent sub-daily cycles (up to 6 runs) inside the requested span
    const recentWindowHours = Math.min(rulerSpanHours, 48);
    const stepCycle = Math.max(cycleHours, rulerStep === "12h" ? 12 : cycleHours);
    for (
      let h = 0;
      h <= recentWindowHours && chosen.size < 6;
      h += stepCycle
    ) {
      const tsMs = anchorMs - h * 3600 * 1000;
      if (nowMs - tsMs <= rulerSpanHours * 3600 * 1000 + 3600 * 1000) {
        chosen.add(new Date(tsMs).toISOString().slice(0, 13) + ":00");
      }
    }
  }

  if (wantExtendedDays) {
    // Capture archived 00 UTC runs past D-7 out to rulerSpanHours (up to 6 extra runs)
    const spanDays = Math.min(30, Math.ceil(rulerSpanHours / 24));
    const extraDays = spanDays - 7;
    const stride = Math.max(1, Math.ceil(extraDays / 5));
    const todayUtcMs = Date.UTC(
      new Date(nowMs).getUTCFullYear(),
      new Date(nowMs).getUTCMonth(),
      new Date(nowMs).getUTCDate()
    );
    for (let d = 8; d <= spanDays && chosen.size < 10; d += stride) {
      const tsMs = todayUtcMs - d * 24 * 3600 * 1000;
      chosen.add(new Date(tsMs).toISOString().slice(0, 13) + ":00");
    }
    // Always include the oldest boundary day
    if (chosen.size < 10) {
      const oldestMs = todayUtcMs - spanDays * 24 * 3600 * 1000;
      chosen.add(new Date(oldestMs).toISOString().slice(0, 13) + ":00");
    }
  }

  return Array.from(chosen).sort();
}

async function fetchSingleArchivedRun(
  config: OpenMeteoModelConfig,
  location: LocationPoint,
  runIso: string,
  nowMs = Date.now()
): Promise<ForecastRun | null> {
  const locKey = makeLocationKey(location.latitude, location.longitude);
  const cacheKey = `${config.apiModel}|${locKey}|${runIso}`;
  const cached = singleRunCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.run;
  }

  const url = new URL(SINGLE_RUNS_ENDPOINT);
  url.searchParams.set("latitude", location.latitude.toFixed(4));
  url.searchParams.set("longitude", location.longitude.toFixed(4));
  url.searchParams.set("models", config.apiModel);
  url.searchParams.set("run", runIso);
  url.searchParams.set("hourly", config.supportedHourly.join(","));
  url.searchParams.set("timezone", "auto");

  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) {
      singleRunCache.set(cacheKey, {
        expiresAt: Date.now() + 5 * 60 * 1000,
        run: null,
      });
      return null;
    }
    const data = (await res.json()) as OpenMeteoRawResponse;
    if (data.error || !data.hourly?.time?.length) {
      singleRunCache.set(cacheKey, {
        expiresAt: Date.now() + 5 * 60 * 1000,
        run: null,
      });
      return null;
    }

    const times = data.hourly.time;
    const points: WeatherDataPoint[] = [];
    let nonNullCount = 0;

    for (let i = 0; i < times.length; i++) {
      const time = String(times[i]);
      const values: Partial<Record<MetricKey, number | null>> = {};
      for (const metric of config.supportedHourly) {
        const raw = data.hourly[metric]?.[i];
        if (typeof raw === "number" && !Number.isNaN(raw)) {
          values[metric] =
            metric === "visibility" ? Math.round((raw / 1000) * 100) / 100 : raw;
          nonNullCount++;
        } else {
          values[metric] = null;
        }
      }
      points.push({ time, values });
    }

    if (nonNullCount === 0) {
      return null;
    }

    const issuedIso = `${runIso}:00Z`;
    const issuedMs = Date.parse(issuedIso);
    const leadHours = Math.max(
      0,
      Math.round(((nowMs - issuedMs) / (3600 * 1000)) * 10) / 10
    );
    const leadDays = Math.round((leadHours / 24) * 1000) / 1000;

    const run: ForecastRun = {
      runId: `single-${runIso}`,
      label: `${runIso.slice(5, 16).replace("T", " ")} UTC`,
      providerId: config.providerId,
      leadDays,
      issuedAt: issuedIso,
      sourceKind: "single_run",
      points,
    };

    singleRunCache.set(cacheKey, {
      expiresAt: Date.now() + SINGLE_RUN_CACHE_TTL_MS,
      run,
    });
    return run;
  } catch {
    return null;
  }
}

async function fetchBatch(
  location: LocationPoint,
  apiModel: string,
  metrics: MetricKey[],
  pastDays: number,
  forecastDays: number
): Promise<OpenMeteoRawResponse> {
  const url = new URL(PREVIOUS_RUNS_ENDPOINT);
  url.searchParams.set("latitude", location.latitude.toFixed(4));
  url.searchParams.set("longitude", location.longitude.toFixed(4));
  url.searchParams.set("models", apiModel);
  url.searchParams.set("hourly", expandMetricVariables(metrics));
  url.searchParams.set("past_days", String(pastDays));
  url.searchParams.set("forecast_days", String(forecastDays));
  url.searchParams.set("timezone", "auto");

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`Open-Meteo HTTP ${res.status} for ${apiModel}`);
  }
  const data = (await res.json()) as OpenMeteoRawResponse;
  if (data.error) {
    throw new Error(data.reason ?? `Open-Meteo API error for ${apiModel}`);
  }
  return data;
}

export function normalizeOpenMeteoHourlyRuns(
  providerId: ProviderId,
  batchA: OpenMeteoRawResponse,
  batchB: OpenMeteoRawResponse,
  nowMs = Date.now()
): {
  timezone: string;
  utcOffsetSeconds: number;
  nowLocalIso: string;
  hourlyRuns: ForecastRun[];
} {
  const timezone = batchA.timezone || batchB.timezone || "UTC";
  const utcOffsetSeconds =
    batchA.utc_offset_seconds ?? batchB.utc_offset_seconds ?? 0;
  const nowLocalIso = formatLocalNowIso(utcOffsetSeconds);
  const times = batchA.hourly?.time ?? batchB.hourly?.time ?? [];

  const mergedHourly: Record<string, Array<number | string | null>> = {
    ...(batchA.hourly ?? {}),
    ...(batchB.hourly ?? {}),
  };

  const runs: ForecastRun[] = [];

  for (const lead of [...LEAD_DAYS].reverse()) {
    const suffix = lead === 0 ? "" : `_previous_day${lead}`;
    const points: WeatherDataPoint[] = [];
    let nonNullCount = 0;

    for (let i = 0; i < times.length; i++) {
      const time = String(times[i]);
      const values: Partial<Record<MetricKey, number | null>> = {};

      for (const metric of ALL_HOURLY_METRICS) {
        const col = mergedHourly[`${metric}${suffix}`];
        const raw = col?.[i];
        if (typeof raw === "number" && !Number.isNaN(raw)) {
          // Open-Meteo returns visibility in meters; normalize to kilometers.
          const normalized =
            metric === "visibility" ? Math.round((raw / 1000) * 100) / 100 : raw;
          values[metric] = normalized;
          nonNullCount++;
        } else {
          values[metric] = null;
        }
      }

      points.push({ time, values });
    }

    if (nonNullCount === 0) {
      continue;
    }

    const issuedAt = new Date(
      nowMs - lead * 24 * 60 * 60 * 1000
    ).toISOString();

    runs.push({
      runId: `lead-${lead}`,
      label:
        lead === 0
          ? "Latest (D-0)"
          : lead === 1
            ? "1 day ago (D-1)"
            : `${lead} days ago (D-${lead})`,
      providerId,
      leadDays: lead,
      issuedAt,
      sourceKind: lead === 0 ? "live" : "previous_runs",
      points,
    });
  }

  return {
    timezone,
    utcOffsetSeconds,
    nowLocalIso,
    hourlyRuns: runs,
  };
}

async function fetchCachedModelPayload(
  config: OpenMeteoModelConfig,
  location: LocationPoint,
  pastDays: number,
  forecastDays: number
): Promise<CachedModelPayload> {
  const cacheKey = `${config.apiModel}|${makeLocationKey(
    location.latitude,
    location.longitude
  )}|${pastDays}|${forecastDays}`;

  const cached = modelCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const [batchA, batchB] = await Promise.all([
    fetchBatch(location, config.apiModel, BATCH_A_METRICS, pastDays, forecastDays),
    fetchBatch(location, config.apiModel, BATCH_B_METRICS, pastDays, forecastDays),
  ]);

  const normalized = normalizeOpenMeteoHourlyRuns(
    config.providerId,
    batchA,
    batchB
  );

  const payload: CachedModelPayload = {
    expiresAt: Date.now() + CACHE_TTL_MS,
    ...normalized,
  };
  modelCache.set(cacheKey, payload);
  return payload;
}

/**
 * Fetches observed/reanalysis past weather ("actuals") using Open-Meteo best_match
 * D-0 assimilated series up to `nowLocalIso`.
 */
export async function fetchOpenMeteoObserved(
  location: LocationPoint,
  granularity: Granularity,
  pastDays: number,
  forecastDays: number,
  hourlyDayOffset: number
): Promise<{
  timezone: string;
  nowLocalIso: string;
  observed: WeatherDataPoint[];
}> {
  const bestConfig = OPEN_METEO_MODELS[0];
  const payload = await fetchCachedModelPayload(
    bestConfig,
    location,
    pastDays,
    forecastDays
  );

  const d0 = payload.hourlyRuns.find((r) => r.leadDays === 0);
  if (!d0) {
    return {
      timezone: payload.timezone,
      nowLocalIso: payload.nowLocalIso,
      observed: [],
    };
  }

  const pastHourly = d0.points.filter((pt) => pt.time <= payload.nowLocalIso);

  if (granularity === "daily") {
    const todayStr = payload.nowLocalIso.slice(0, 10);
    // Include past completed days and today's observed-to-date aggregate
    const observedDaily = aggregateHourlyToDaily(pastHourly).filter(
      (pt) => pt.time <= todayStr
    );
    return {
      timezone: payload.timezone,
      nowLocalIso: payload.nowLocalIso,
      observed: observedDaily,
    };
  }

  void hourlyDayOffset;
  const sliced = sliceHourlyRange(
    pastHourly,
    payload.nowLocalIso,
    pastDays,
    forecastDays
  );
  return {
    timezone: payload.timezone,
    nowLocalIso: payload.nowLocalIso,
    observed: sliced,
  };
}

export function createOpenMeteoProvider(
  config: OpenMeteoModelConfig
): WeatherProvider {
  const metadata: ProviderMetadata = {
    providerId: config.providerId,
    name: config.name,
    shortName: config.shortName,
    color: config.color,
    description: config.description,
    supportsInstantHistory: true,
    supportedMetrics: {
      daily: config.supportedDaily,
      hourly: config.supportedHourly,
    },
  };

  return {
    metadata,
    async fetchTimeline(params: ProviderFetchParams): Promise<ProviderBundle> {
      try {
        const payload = await fetchCachedModelPayload(
          config,
          params.location,
          params.pastDays,
          params.forecastDays
        );

        const locationKey = makeLocationKey(
          params.location.latitude,
          params.location.longitude
        );

        const transformedRuns: ForecastRun[] = payload.hourlyRuns.map((run) => ({
          ...run,
          points:
            params.granularity === "daily"
              ? aggregateHourlyToDaily(run.points)
              : sliceHourlyRange(
                  run.points,
                  params.nowLocalIso,
                  params.pastDays,
                  params.forecastDays
                ),
        }));

        // Supplement with archived Open-Meteo Single Runs when sub-daily steps or >7d span are requested
        const singleRunTimestamps = buildSingleRunTimestamps(
          config.apiModel,
          params.rulerSpanHours ?? 168,
          params.rulerStep ?? "1d"
        );
        let singleRuns: ForecastRun[] = [];
        if (singleRunTimestamps.length > 0) {
          const settled = await Promise.allSettled(
            singleRunTimestamps.map((runIso) =>
              fetchSingleArchivedRun(config, params.location, runIso)
            )
          );
          singleRuns = settled
            .filter(
              (r): r is PromiseFulfilledResult<ForecastRun> =>
                r.status === "fulfilled" && r.value !== null
            )
            .map((r) => ({
              ...r.value,
              points:
                params.granularity === "daily"
                  ? aggregateHourlyToDaily(r.value.points)
                  : sliceHourlyRange(
                      r.value.points,
                      params.nowLocalIso,
                      params.pastDays,
                      params.forecastDays
                    ),
            }));
        }

        // Also include any older (>7d) SQLite snapshots if the user tracked this location
        const storedRuns = params.snapshotStore
          .listRuns(locationKey, config.providerId, params.granularity, 32)
          .filter((r) => r.leadDays > 7.2);

        // Merge & deduplicate runs that are very close in lead time (preferring single_run for sub-daily)
        const merged: ForecastRun[] = [...transformedRuns];
        for (const extra of [...singleRuns, ...storedRuns]) {
          const nearExisting = merged.some(
            (existing) => Math.abs(existing.leadDays - extra.leadDays) < 0.06
          );
          if (!nearExisting) {
            merged.push(extra);
          }
        }
        const combinedRuns = merged.sort((a, b) => b.leadDays - a.leadDays);

        return {
          providerId: metadata.providerId,
          name: metadata.name,
          shortName: metadata.shortName,
          color: metadata.color,
          description: metadata.description,
          supportsInstantHistory: true,
          supportedMetrics: metadata.supportedMetrics[params.granularity],
          runs: combinedRuns,
          snapshotCount: params.snapshotStore.countSnapshots(
            locationKey,
            config.providerId
          ),
          status: "ok",
        };
      } catch (err) {
        return {
          providerId: metadata.providerId,
          name: metadata.name,
          shortName: metadata.shortName,
          color: metadata.color,
          description: metadata.description,
          supportsInstantHistory: true,
          supportedMetrics: metadata.supportedMetrics[params.granularity],
          runs: [],
          snapshotCount: 0,
          status: "error",
          warning:
            err instanceof Error ? err.message : "Failed to fetch Open-Meteo data",
        };
      }
    },
  };
}
