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
import {
  extractSingleFileFromZip,
  haversineKm,
  HUNGAROMET_USER_AGENT,
  HUNGARY_TIMEZONE,
  mapHungaroMetCodeToWmo,
  round2,
  toLocalHourIso,
} from "./hungaromet-common";
import type { ProviderFetchParams, WeatherProvider } from "./types";

const ODP_LATEST_URL =
  "https://odp.met.hu/weather/weather_reports/synoptic/hungary/hourly/csv/HABP_1H_SYNOP_LATEST.csv.zip";
const ODP_STATION_NOW_URL = (stationNumber: string) =>
  `https://odp.met.hu/climate/observations_hungary/hourly/now/HABP_1H_${stationNumber}_now.zip`;

const ODP_SUPPORTED_HOURLY: MetricKey[] = [
  "temperature_2m",
  "precipitation",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "relative_humidity_2m",
  "surface_pressure",
  "visibility",
  "shortwave_radiation",
];

const ODP_SUPPORTED_DAILY: MetricKey[] = [
  "temperature_2m_max",
  "temperature_2m_min",
  "temperature_2m",
  "precipitation",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "relative_humidity_2m",
  "surface_pressure",
  "shortwave_radiation",
];

const ODP_CACHE_TTL_MS = 10 * 60 * 1000;
const ODP_MAX_STATION_DISTANCE_KM = 50;

export interface OdpSynopStationRow {
  stationNumber: string;
  stationName: string;
  latitude: number;
  longitude: number;
  elevation: number | null;
  timeRaw: string;
  rowMap: Record<string, number | null>;
}

interface OdpLatestCache {
  expiresAt: number;
  stations: OdpSynopStationRow[];
}

interface OdpStationCacheEntry {
  expiresAt: number;
  issuedAt: string;
  stationNumber: string;
  stationName: string;
  elevation: number | null;
  hourlyPoints: WeatherDataPoint[];
  dailyPoints: WeatherDataPoint[];
}

let latestStationsCache: OdpLatestCache | null = null;
const stationNowCache = new Map<string, OdpStationCacheEntry>();

function parseOdpNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const cleaned = raw.trim();
  if (!cleaned || cleaned === "-999" || cleaned === "-999.0") return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val === -999) return null;
  return Object.is(val, -0) ? 0 : val;
}

function odpTimeRawToUtcIso(timeRaw: string): string | null {
  const digits = timeRaw.trim();
  if (!/^\d{12}$/.test(digits)) return null;
  const y = digits.slice(0, 4);
  const mo = digits.slice(4, 6);
  const d = digits.slice(6, 8);
  const h = digits.slice(8, 10);
  const mi = digits.slice(10, 12);
  return `${y}-${mo}-${d}T${h}:${mi}:00.000Z`;
}

function mapOdpRowToPoint(
  rowMap: Record<string, number | null>,
  timeRaw: string,
  timezone: string
): { utcIso: string; point: WeatherDataPoint; tn: number | null; tx: number | null } | null {
  const utcIso = odpTimeRawToUtcIso(timeRaw);
  if (!utcIso) return null;

  const localHour = toLocalHourIso(utcIso, timezone);
  const t = rowMap.t ?? null;
  const r = rowMap.r ?? null;
  const u = rowMap.u ?? null;
  const p0 = rowMap.p0 ?? rowMap.p ?? null;
  const fs = rowMap.fs ?? rowMap.f ?? null;
  const fx = rowMap.fx ?? null;
  const fsd = rowMap.fsd ?? rowMap.fd ?? null;
  const v = rowMap.v ?? null;
  const sr = rowMap.sr ?? null;
  const we = rowMap.we ?? null;

  const values: Partial<Record<MetricKey, number | null>> = {
    temperature_2m: t !== null ? round2(t) : null,
    precipitation: r !== null ? round2(r) : null,
    relative_humidity_2m: u !== null ? round2(u) : null,
    surface_pressure: p0 !== null ? round2(p0) : null,
    // Wind speed/gusts are m/s in HungaroMet ODP -> normalize to km/h
    wind_speed_10m: fs !== null ? round2(fs * 3.6) : null,
    wind_gusts_10m: fx !== null ? round2(fx * 3.6) : null,
    wind_direction_10m: fsd !== null ? round2(fsd) : null,
    // Visibility is meters -> normalize to km
    visibility: v !== null ? round2(v / 1000) : null,
    // Global solar radiation sum is J/cm² per hour -> mean W/m²
    shortwave_radiation: sr !== null ? round2((sr * 10000) / 3600) : null,
  };

  return {
    utcIso,
    point: {
      time: localHour,
      values,
      weatherCode: mapHungaroMetCodeToWmo(we),
    },
    tn: rowMap.tn ?? null,
    tx: rowMap.tx ?? null,
  };
}

function hasAnyObservedMetric(rowMap: Record<string, number | null>): boolean {
  for (const key of ["t", "r", "u", "p0", "p", "fs", "f", "fx", "v", "sr"]) {
    if (typeof rowMap[key] === "number" && Number.isFinite(rowMap[key])) {
      return true;
    }
  }
  return false;
}

export function parseOdpSynopLatestCsv(csv: string): OdpSynopStationRow[] {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  const headerIdx = lines.findIndex((l) => l.startsWith("Time;"));
  if (headerIdx === -1) return [];

  const cols = lines[headerIdx].split(";").map((c) => c.trim());
  const byStation = new Map<string, OdpSynopStationRow>();

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const parts = lines[i].split(";");
    if (parts.length < 6) continue;

    const rawObj: Record<string, string> = {};
    for (let c = 0; c < cols.length && c < parts.length; c++) {
      rawObj[cols[c]] = parts[c];
    }

    const timeRaw = (rawObj.Time ?? "").trim();
    const stationNumber = (rawObj.StationNumber ?? "").trim();
    const stationName = (rawObj.StationName ?? "").trim();
    const latitude = parseOdpNumber(rawObj.Latitude);
    const longitude = parseOdpNumber(rawObj.Longitude);
    const elevation = parseOdpNumber(rawObj.Elevation);

    if (
      !stationNumber ||
      !timeRaw ||
      latitude === null ||
      longitude === null
    ) {
      continue;
    }

    const rowMap: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(rawObj)) {
      if (
        k === "Time" ||
        k === "StationNumber" ||
        k === "StationName" ||
        k === "EOR" ||
        k === "fxdat" ||
        k.startsWith("Q_")
      ) {
        continue;
      }
      rowMap[k] = parseOdpNumber(v);
    }

    const prev = byStation.get(stationNumber);
    if (!prev || timeRaw.localeCompare(prev.timeRaw) >= 0) {
      byStation.set(stationNumber, {
        stationNumber,
        stationName: stationName || `Station ${stationNumber}`,
        latitude,
        longitude,
        elevation,
        timeRaw,
        rowMap,
      });
    }
  }

  return Array.from(byStation.values());
}

export function parseOdpStationNowCsv(
  csv: string,
  timezone = HUNGARY_TIMEZONE
): {
  issuedAt: string;
  hourlyPoints: WeatherDataPoint[];
  dailyPoints: WeatherDataPoint[];
} {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  const headerIdx = lines.findIndex(
    (l) => l.includes("StationNumber") && l.includes("Time")
  );
  if (headerIdx === -1) {
    throw new Error("Could not locate header row in HungaroMet ODP station CSV.");
  }

  const cols = lines[headerIdx].split(";").map((c) => c.trim());
  const hourlyByTime = new Map<string, WeatherDataPoint>();
  const dailyExtremes = new Map<string, { min?: number; max?: number }>();
  let latestUtcIso = "";

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const parts = lines[i].split(";");
    if (parts.length < 4) continue;

    const rawObj: Record<string, string> = {};
    for (let c = 0; c < cols.length && c < parts.length; c++) {
      rawObj[cols[c]] = parts[c];
    }

    const timeRaw = (rawObj.Time ?? "").trim();
    if (!timeRaw) continue;

    const rowMap: Record<string, number | null> = {};
    for (const [k, v] of Object.entries(rawObj)) {
      if (
        k === "Time" ||
        k === "StationNumber" ||
        k === "StationName" ||
        k === "EOR" ||
        k === "fxdat" ||
        k.startsWith("Q_")
      ) {
        continue;
      }
      rowMap[k] = parseOdpNumber(v);
    }

    const mapped = mapOdpRowToPoint(rowMap, timeRaw, timezone);
    if (!mapped) continue;

    if (!latestUtcIso || mapped.utcIso.localeCompare(latestUtcIso) > 0) {
      latestUtcIso = mapped.utcIso;
    }

    hourlyByTime.set(mapped.point.time, mapped.point);

    const dayKey = mapped.point.time.slice(0, 10);
    if (mapped.tn !== null || mapped.tx !== null) {
      const ext = dailyExtremes.get(dayKey) ?? {};
      if (mapped.tn !== null) {
        ext.min = ext.min === undefined ? mapped.tn : Math.min(ext.min, mapped.tn);
      }
      if (mapped.tx !== null) {
        ext.max = ext.max === undefined ? mapped.tx : Math.max(ext.max, mapped.tx);
      }
      dailyExtremes.set(dayKey, ext);
    }
  }

  const hourlyPoints = Array.from(hourlyByTime.values()).sort((a, b) =>
    a.time.localeCompare(b.time)
  );
  if (hourlyPoints.length === 0) {
    throw new Error("HungaroMet ODP station CSV contained no valid rows.");
  }

  const dailyPoints = aggregateHourlyToDaily(hourlyPoints).map((pt) => {
    const ext = dailyExtremes.get(pt.time);
    if (!ext) return pt;
    return {
      ...pt,
      values: {
        ...pt.values,
        ...(ext.min !== undefined
          ? {
              temperature_2m_min:
                typeof pt.values.temperature_2m_min === "number"
                  ? round2(Math.min(pt.values.temperature_2m_min, ext.min))
                  : round2(ext.min),
            }
          : {}),
        ...(ext.max !== undefined
          ? {
              temperature_2m_max:
                typeof pt.values.temperature_2m_max === "number"
                  ? round2(Math.max(pt.values.temperature_2m_max, ext.max))
                  : round2(ext.max),
            }
          : {}),
      },
    };
  });

  return {
    issuedAt: latestUtcIso || new Date().toISOString(),
    hourlyPoints,
    dailyPoints,
  };
}

async function fetchLatestSynopStations(): Promise<OdpSynopStationRow[]> {
  if (latestStationsCache && latestStationsCache.expiresAt > Date.now()) {
    return latestStationsCache.stations;
  }

  const res = await fetch(ODP_LATEST_URL, {
    headers: { "User-Agent": HUNGAROMET_USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`HungaroMet ODP LATEST HTTP ${res.status}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const { content } = extractSingleFileFromZip(buf);
  const stations = parseOdpSynopLatestCsv(content);
  if (stations.length === 0) {
    throw new Error("HungaroMet ODP LATEST archive contained no stations.");
  }

  latestStationsCache = {
    expiresAt: Date.now() + ODP_CACHE_TTL_MS,
    stations,
  };
  return stations;
}

function findNearestOdpStation(
  stations: OdpSynopStationRow[],
  lat: number,
  lon: number
): { station: OdpSynopStationRow; distanceKm: number } | null {
  const ranked = stations
    .map((station) => ({
      station,
      distanceKm: round2(
        haversineKm(lat, lon, station.latitude, station.longitude)
      ),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const withTemp = ranked.find(
    (item) => typeof item.station.rowMap.t === "number"
  );
  if (withTemp) return withTemp;

  const withAny = ranked.find((item) =>
    hasAnyObservedMetric(item.station.rowMap)
  );
  return withAny ?? ranked[0] ?? null;
}

export async function fetchAndRecordHungaroMetOdpSnapshot(
  location: LocationPoint,
  snapshotStore: SnapshotStore,
  timezone = HUNGARY_TIMEZONE
): Promise<OdpStationCacheEntry & { distanceKm: number }> {
  const stations = await fetchLatestSynopStations();
  const nearest = findNearestOdpStation(
    stations,
    location.latitude,
    location.longitude
  );

  if (!nearest) {
    throw new Error("No HungaroMet ODP stations found.");
  }
  if (nearest.distanceKm > ODP_MAX_STATION_DISTANCE_KM) {
    throw new Error(
      `Location is outside HungaroMet ODP station coverage (nearest station ${nearest.station.stationName} is ${nearest.distanceKm.toFixed(1)} km away).`
    );
  }

  const { station, distanceKm } = nearest;
  const cacheKey = `${station.stationNumber}|${timezone}`;
  const cached = stationNowCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached, distanceKm };
  }

  let parsed: {
    issuedAt: string;
    hourlyPoints: WeatherDataPoint[];
    dailyPoints: WeatherDataPoint[];
  };

  try {
    const res = await fetch(ODP_STATION_NOW_URL(station.stationNumber), {
      headers: { "User-Agent": HUNGAROMET_USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const { content } = extractSingleFileFromZip(buf);
    parsed = parseOdpStationNowCsv(content, timezone);
  } catch {
    // Graceful fallback to the single latest row from HABP_1H_SYNOP_LATEST
    const mapped = mapOdpRowToPoint(station.rowMap, station.timeRaw, timezone);
    if (!mapped) {
      throw new Error(
        `Could not parse latest observation for station #${station.stationNumber}.`
      );
    }
    const hourlyPoints = [mapped.point];
    parsed = {
      issuedAt: mapped.utcIso,
      hourlyPoints,
      dailyPoints: aggregateHourlyToDaily(hourlyPoints),
    };
  }

  const locationKey = makeLocationKey(location.latitude, location.longitude);

  snapshotStore.saveSnapshot({
    locationKey,
    providerId: "hungaromet_odp",
    granularity: "hourly",
    issuedAt: parsed.issuedAt,
    points: parsed.hourlyPoints,
  });

  snapshotStore.saveSnapshot({
    locationKey,
    providerId: "hungaromet_odp",
    granularity: "daily",
    issuedAt: parsed.issuedAt,
    points: parsed.dailyPoints,
  });

  const entry: OdpStationCacheEntry = {
    expiresAt: Date.now() + ODP_CACHE_TTL_MS,
    issuedAt: parsed.issuedAt,
    stationNumber: station.stationNumber,
    stationName: station.stationName,
    elevation: station.elevation,
    hourlyPoints: parsed.hourlyPoints,
    dailyPoints: parsed.dailyPoints,
  };
  stationNowCache.set(cacheKey, entry);
  return { ...entry, distanceKm };
}

export const hungarometOdpProvider: WeatherProvider = {
  metadata: {
    providerId: "hungaromet_odp",
    name: "HungaroMet ODP (Live Stations)",
    shortName: "HungaroMet ODP",
    color: "#b45309",
    description:
      "Official HungaroMet Open Data Portal (odp.met.hu) hourly synoptic weather station observations for Hungary (past ~36h actual measurements, nearest station).",
    supportsInstantHistory: false,
    supportedMetrics: {
      daily: ODP_SUPPORTED_DAILY,
      hourly: ODP_SUPPORTED_HOURLY,
    },
  } satisfies ProviderMetadata,

  async fetchTimeline(params: ProviderFetchParams): Promise<ProviderBundle> {
    const locationKey = makeLocationKey(
      params.location.latitude,
      params.location.longitude
    );
    const timezone = params.location.timezone || HUNGARY_TIMEZONE;
    const meta = this.metadata;

    try {
      const liveEntry = await fetchAndRecordHungaroMetOdpSnapshot(
        params.location,
        params.snapshotStore,
        timezone
      );

      const storedRuns = params.snapshotStore.listRuns(
        locationKey,
        "hungaromet_odp",
        params.granularity,
        120
      );

      const runs: ForecastRun[] = storedRuns.map((run, idx) => {
        const isLatest = idx === storedRuns.length - 1;
        return {
          ...run,
          leadDays: isLatest ? 0 : run.leadDays,
          label: isLatest
            ? `Latest — ${liveEntry.stationName} (#${liveEntry.stationNumber}, ${liveEntry.distanceKm.toFixed(1)} km)`
            : run.label,
          sourceKind: isLatest ? "live" : "sqlite_snapshot",
          points:
            params.granularity === "hourly"
              ? sliceHourlyRange(
                  run.points,
                  params.nowLocalIso,
                  Math.max(2, params.pastDays),
                  params.forecastDays
                )
              : run.points,
        };
      });

      const snapshotCount = params.snapshotStore.countSnapshots(
        locationKey,
        "hungaromet_odp"
      );

      const elevText =
        liveEntry.elevation !== null ? `, elev. ${liveEntry.elevation} m` : "";
      const warning = `Matched nearest HungaroMet ODP station: ${liveEntry.stationName} (#${liveEntry.stationNumber}, ${liveEntry.distanceKm.toFixed(1)} km away${elevText}). Shows official hourly observed measurements (past ~36h).`;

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
        warning,
      };
    } catch (err) {
      const storedRuns = params.snapshotStore.listRuns(
        locationKey,
        "hungaromet_odp",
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
            ? `HungaroMet ODP fetch failed: ${err.message}`
            : "HungaroMet ODP fetch failed.",
      };
    }
  },
};
