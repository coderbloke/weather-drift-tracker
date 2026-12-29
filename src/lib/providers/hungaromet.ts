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
  haversineKm,
  HUNGAROMET_USER_AGENT,
  mapHungaroMetCodeToWmo,
  round2,
} from "./hungaromet-common";
import type { ProviderFetchParams, WeatherProvider } from "./types";

const HUNGAROMET_ENDPOINT =
  "https://www.met.hu/idojaras/elorejelzes/magyarorszagi_telepulesek/main.php";

const HUNGAROMET_SUPPORTED_HOURLY: MetricKey[] = [
  "temperature_2m",
  "precipitation",
  "rain",
  "snowfall",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "cloud_cover",
  "surface_pressure",
];

const HUNGAROMET_SUPPORTED_DAILY: MetricKey[] = [
  "temperature_2m_max",
  "temperature_2m_min",
  "temperature_2m",
  "precipitation",
  "rain",
  "snowfall",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "cloud_cover",
  "surface_pressure",
];

const HU_MONTHS: Record<string, number> = {
  januar: 1,
  "január": 1,
  februar: 2,
  "február": 2,
  marcius: 3,
  "március": 3,
  aprilis: 4,
  "április": 4,
  majus: 5,
  "május": 5,
  junius: 6,
  "június": 6,
  julius: 7,
  "július": 7,
  augusztus: 8,
  szeptember: 9,
  oktober: 10,
  "október": 10,
  november: 11,
  december: 12,
};

interface HungaroMetCacheEntry {
  expiresAt: number;
  issuedAt: string;
  snappedLat: number | null;
  snappedLon: number | null;
  distanceKm: number | null;
  hourlyPoints: WeatherDataPoint[];
  dailyPoints: WeatherDataPoint[];
}

const HUNGAROMET_CACHE_TTL_MS = 10 * 60 * 1000;
const hungarometCache = new Map<string, HungaroMetCacheEntry>();

function parseNumeric(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/&nbsp;/gi, " ")
    .replace(/,/g, ".")
    .trim();
  if (!cleaned || cleaned === "-") return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Object.is(num, -0) ? 0 : round2(num);
}

function parseIssuedAtUtc(html: string): string {
  // Format 1 (tooltip): "2026-12-29 10 10:46 UTC"
  const m1 = html.match(/(\d{4}-\d{2}-\d{2})\s+\d{2}\s+(\d{1,2}:\d{2})\s*UTC/i);
  if (m1) {
    const [hh, mm] = m1[2].split(":");
    return `${m1[1]}T${hh.padStart(2, "0")}:${mm}:00.000Z`;
  }

  // Format 2 (visible footer): "HungaroMet: 2026. december 29. 11:46 (10:46 &nbsp;UTC)"
  const m2 = html.match(
    /HungaroMet:\s*(\d{4})\.\s*([a-záéíóöőúüű]+)\s+(\d{1,2})\.\s+\d{1,2}:\d{2}\s*\((\d{1,2}:\d{2})\s*(?:&nbsp;|\s)*UTC\)/i
  );
  if (m2) {
    const year = m2[1];
    const monthNum = HU_MONTHS[m2[2].toLowerCase()];
    if (monthNum) {
      const month = String(monthNum).padStart(2, "0");
      const day = m2[3].padStart(2, "0");
      const [hh, mm] = m2[4].split(":");
      return `${year}-${month}-${day}T${hh.padStart(2, "0")}:${mm}:00.000Z`;
    }
  }

  return new Date().toISOString();
}

function resolveYearForMonthDay(
  month: number,
  day: number,
  issuedAtIso: string
): number {
  const issuedDate = new Date(issuedAtIso);
  const validIssued = Number.isNaN(issuedDate.getTime())
    ? new Date()
    : issuedDate;
  const issuedYear = validIssued.getUTCFullYear();
  const issuedUtcMidnight = Date.UTC(
    issuedYear,
    validIssued.getUTCMonth(),
    validIssued.getUTCDate()
  );

  for (const candidateYear of [issuedYear - 1, issuedYear, issuedYear + 1]) {
    const candidateMs = Date.UTC(candidateYear, month - 1, day);
    const diffDays = (candidateMs - issuedUtcMidnight) / 86400000;
    if (diffDays >= -3 && diffDays <= 30) {
      return candidateYear;
    }
  }
  return issuedYear;
}

export interface NormalizedHungaroMetForecast {
  issuedAt: string;
  snappedLat: number | null;
  snappedLon: number | null;
  distanceKm: number | null;
  hourlyPoints: WeatherDataPoint[];
  dailyPoints: WeatherDataPoint[];
}

export function normalizeHungaroMetTableHtml(
  html: string,
  requestedLat: number,
  requestedLon: number
): NormalizedHungaroMetForecast {
  let snappedLat: number | null = null;
  let snappedLon: number | null = null;
  let distanceKm: number | null = null;

  const coordMatch = html.match(/<!--lon=([0-9.-]+)\s+lat=([0-9.-]+)-->/i);
  if (coordMatch) {
    snappedLon = Number(coordMatch[1]);
    snappedLat = Number(coordMatch[2]);
    if (Number.isFinite(snappedLat) && Number.isFinite(snappedLon)) {
      distanceKm = round2(
        haversineKm(requestedLat, requestedLon, snappedLat, snappedLon)
      );
      if (distanceKm > 45) {
        throw new Error(
          `Location is outside HungaroMet Hungary coverage (nearest grid point is ${distanceKm.toFixed(0)} km away).`
        );
      }
    }
  }

  const issuedAt = parseIssuedAtUtc(html);

  const tableMatch = html.match(
    /<table[^>]*class=['"]?tbl-def1['"]?[^>]*>([\s\S]*?)<\/table>/i
  );
  const tableHtml = tableMatch ? tableMatch[1] : html;
  const rows = tableHtml.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? [];

  let currentDateStr: string | null = null;
  const hourlyByTime = new Map<string, WeatherDataPoint>();
  const dailyMinMaxMap = new Map<
    string,
    { min?: number | null; max?: number | null }
  >();

  for (const rowHtml of rows) {
    // Track calendar date across rowspan cells (<th class='naptar'>)
    const calMatch = rowHtml.match(
      /<th[^>]*class=['"]?naptar['"]?[^>]*>([\s\S]*?)<\/th>/i
    );
    if (calMatch) {
      const divs = Array.from(
        calMatch[1].matchAll(/<div[^>]*>([\s\S]*?)<\/div>/gi)
      ).map((m) => m[1].replace(/<[^>]+>/g, "").trim());
      if (divs.length >= 2) {
        const monthNum = HU_MONTHS[divs[0].toLowerCase()];
        const dayNum = Number(divs[1]);
        if (monthNum && Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31) {
          const year = resolveYearForMonthDay(monthNum, dayNum, issuedAt);
          currentDateStr = `${year}-${String(monthNum).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
        }
      }
    }

    const hourMatch = rowHtml.match(
      /<td[^>]*class=['"]ora[^'"]*['"][^>]*>\s*(\d{1,2}):00\s*<\/td>/i
    );
    if (!hourMatch || !currentDateStr) continue;

    const hourStr = hourMatch[1].padStart(2, "0");
    const time = `${currentDateStr}T${hourStr}:00`;

    // Record daily Min (N) / Max (X) without polluting hourly values
    const minMaxMatch = rowHtml.match(
      /<td[^>]*class=['"]T\s+([NX])[^'"]*['"][^>]*>[\s\S]*?<p>\s*([^<]+?)\s*<\/p>/i
    );
    if (minMaxMatch) {
      const kind = minMaxMatch[1].toUpperCase();
      const mmVal = parseNumeric(minMaxMatch[2]);
      if (mmVal !== null) {
        const existing = dailyMinMaxMap.get(currentDateStr) ?? {};
        if (kind === "N") {
          existing.min =
            existing.min === undefined || existing.min === null
              ? mmVal
              : Math.min(existing.min, mmVal);
        } else if (kind === "X") {
          existing.max =
            existing.max === undefined || existing.max === null
              ? mmVal
              : Math.max(existing.max, mmVal);
        }
        dailyMinMaxMap.set(currentDateStr, existing);
      }
    }

    // Air temperature
    const tempMatch = rowHtml.match(
      /<td[^>]*class=['"]T\s+rbg[^'"]*['"][^>]*>[\s\S]*?<p>\s*(-?\d+(?:[.,]\d+)?)\s*<\/p>/i
    );
    const temperature_2m = tempMatch ? parseNumeric(tempMatch[1]) : null;

    // Collect idoikon cells (first = precip icon cell, second = cloud/sky icon cell)
    const iconCells = Array.from(
      rowHtml.matchAll(/<td[^>]*class=['"]idoikon[^'"]*['"][^>]*>([\s\S]*?)<\/td>/gi)
    );
    const iconOpenTags = Array.from(
      rowHtml.matchAll(/<td[^>]*class=['"]idoikon[^'"]*['"][^>]*>/gi)
    );
    const precipIconContext =
      (iconOpenTags[0]?.[0] ?? "") + " " + (iconCells[0]?.[1] ?? "");
    const cloudIconContext =
      (iconOpenTags[1]?.[0] ?? "") + " " + (iconCells[1]?.[1] ?? "");

    const precipMatch = rowHtml.match(
      /<td[^>]*class=['"]R\s+rbg[^'"]*['"][^>]*>[\s\S]*?<p>\s*(-?\d+(?:[.,]\d+)?)\s*<\/p>/i
    );
    const precipVal = precipMatch ? parseNumeric(precipMatch[1]) : null;

    let precipitation: number | null = precipVal;
    let rain: number | null = null;
    let snowfall: number | null = null;

    if (precipVal !== null) {
      if (precipVal > 0) {
        const lowerCtx = precipIconContext.toLowerCase();
        const isSnow =
          (lowerCtx.includes("havaz") || /\bcm\b/.test(lowerCtx)) &&
          !lowerCtx.includes("havases");
        if (isSnow) {
          precipitation = precipVal;
          snowfall = precipVal;
          rain = 0;
        } else {
          precipitation = precipVal;
          rain = precipVal;
          snowfall = 0;
        }
      } else {
        precipitation = 0;
        rain = 0;
        snowfall = 0;
      }
    }

    // Weather icon code (prefer non-spacer precip icon, else cloud icon)
    const precipIconCodeMatch = precipIconContext.match(/\/w(\d+)[a-z]?\.png/i);
    const cloudIconCodeMatch = cloudIconContext.match(/\/w(\d+)[a-z]?\.png/i);
    const rawIconCode = precipIconCodeMatch
      ? Number(precipIconCodeMatch[1])
      : cloudIconCodeMatch
        ? Number(cloudIconCodeMatch[1])
        : null;
    const weatherCode = mapHungaroMetCodeToWmo(rawIconCode);

    // Cloud cover (%)
    const cloudMatch = rowHtml.match(
      /<td[^>]*class=['"]C\s+rbg[^'"]*['"][^>]*>[\s\S]*?<p>\s*(\d+(?:[.,]\d+)?)\s*<\/p>/i
    );
    const cloud_cover = cloudMatch ? parseNumeric(cloudMatch[1]) : null;

    // Wind direction (degrees from Wikon/Wd tooltip)
    const wdirMatch = rowHtml.match(/\((\d+)\s*fok\)/i);
    const wind_direction_10m = wdirMatch ? parseNumeric(wdirMatch[1]) : null;

    // Wind speed & gusts (km/h) - first Wf is sustained mean, second Wf is peak gust
    const wfMatches = Array.from(
      rowHtml.matchAll(
        /<td[^>]*class=['"]Wf\s+rbg[^'"]*['"][^>]*>[\s\S]*?<p>\s*(\d+(?:[.,]\d+)?)\s*<\/p>/gi
      )
    );
    const wind_speed_10m = wfMatches[0] ? parseNumeric(wfMatches[0][1]) : null;
    const wind_gusts_10m = wfMatches[1] ? parseNumeric(wfMatches[1][1]) : null;

    // Mean sea-level pressure (hPa)
    const pressureMatch = rowHtml.match(
      /<td[^>]*class=['"]P\s+rbg[^'"]*['"][^>]*>[\s\S]*?<p>\s*(\d+(?:[.,]\d+)?)\s*<\/p>/i
    );
    const surface_pressure = pressureMatch
      ? parseNumeric(pressureMatch[1])
      : null;

    const values: Partial<Record<MetricKey, number | null>> = {
      temperature_2m,
      precipitation,
      rain,
      snowfall,
      cloud_cover,
      wind_speed_10m,
      wind_gusts_10m,
      wind_direction_10m,
      surface_pressure,
    };

    hourlyByTime.set(time, {
      time,
      values,
      weatherCode,
    });
  }

  const hourlyPoints = Array.from(hourlyByTime.values()).sort((a, b) =>
    a.time.localeCompare(b.time)
  );

  if (hourlyPoints.length === 0) {
    throw new Error(
      "Could not parse any forecast rows from HungaroMet (met.hu)."
    );
  }

  const dailyPoints = aggregateHourlyToDaily(hourlyPoints).map((pt) => {
    const mm = dailyMinMaxMap.get(pt.time);
    if (!mm) return pt;
    return {
      ...pt,
      values: {
        ...pt.values,
        ...(typeof mm.min === "number" ? { temperature_2m_min: mm.min } : {}),
        ...(typeof mm.max === "number" ? { temperature_2m_max: mm.max } : {}),
      },
    };
  });

  return {
    issuedAt,
    snappedLat,
    snappedLon,
    distanceKm,
    hourlyPoints,
    dailyPoints,
  };
}

export async function fetchAndRecordHungaroMetSnapshot(
  location: LocationPoint,
  snapshotStore: SnapshotStore
): Promise<HungaroMetCacheEntry> {
  const locationKey = makeLocationKey(location.latitude, location.longitude);
  const cached = hungarometCache.get(locationKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const body = new URLSearchParams({
    valtozatlan: "true",
    kod: "0",
    lt: location.latitude.toFixed(2),
    n: location.longitude.toFixed(2),
    tel: location.name,
    c: "tablazat",
  });

  const res = await fetch(HUNGAROMET_ENDPOINT, {
    method: "POST",
    headers: {
      "User-Agent": HUNGAROMET_USER_AGENT,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "text/html,application/xhtml+xml",
    },
    body: body.toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`HungaroMet HTTP ${res.status}`);
  }

  const html = await res.text();
  const normalized = normalizeHungaroMetTableHtml(
    html,
    location.latitude,
    location.longitude
  );

  snapshotStore.saveSnapshot({
    locationKey,
    providerId: "hungaromet",
    granularity: "hourly",
    issuedAt: normalized.issuedAt,
    points: normalized.hourlyPoints,
  });

  snapshotStore.saveSnapshot({
    locationKey,
    providerId: "hungaromet",
    granularity: "daily",
    issuedAt: normalized.issuedAt,
    points: normalized.dailyPoints,
  });

  const entry: HungaroMetCacheEntry = {
    expiresAt: Date.now() + HUNGAROMET_CACHE_TTL_MS,
    ...normalized,
  };
  hungarometCache.set(locationKey, entry);
  return entry;
}

export const hungarometProvider: WeatherProvider = {
  metadata: {
    providerId: "hungaromet",
    name: "HungaroMet (met.hu)",
    shortName: "HungaroMet",
    color: "#0f766e",
    description:
      "Official Hungarian Meteorological Service settlement forecast table (7 days, 6-hourly slots at 01/07/13/19 local time). Hungary coverage only; snapshots are saved to SQLite over time.",
    supportsInstantHistory: false,
    supportedMetrics: {
      daily: HUNGAROMET_SUPPORTED_DAILY,
      hourly: HUNGAROMET_SUPPORTED_HOURLY,
    },
  } satisfies ProviderMetadata,

  async fetchTimeline(params: ProviderFetchParams): Promise<ProviderBundle> {
    const locationKey = makeLocationKey(
      params.location.latitude,
      params.location.longitude
    );
    const meta = this.metadata;

    try {
      const liveEntry = await fetchAndRecordHungaroMetSnapshot(
        params.location,
        params.snapshotStore
      );

      const storedRuns = params.snapshotStore.listRuns(
        locationKey,
        "hungaromet",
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
        "hungaromet"
      );

      const gridNote =
        liveEntry.snappedLat !== null && liveEntry.snappedLon !== null
          ? `Grid point: ${liveEntry.snappedLat.toFixed(2)}, ${liveEntry.snappedLon.toFixed(2)} (${liveEntry.distanceKm?.toFixed(1) ?? "?"} km away).`
          : "";

      const warningParts: string[] = [];
      if (params.granularity === "hourly") {
        warningParts.push(
          "HungaroMet publishes 6-hourly settlement slots (01:00 / 07:00 / 13:00 / 19:00 local time)."
        );
      }
      if (gridNote) warningParts.push(gridNote);
      if (runs.length <= 1) {
        warningParts.push(
          "First HungaroMet snapshot recorded in SQLite; history grows as snapshots are polled over time."
        );
      }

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
        warning: warningParts.length > 0 ? warningParts.join(" ") : undefined,
      };
    } catch (err) {
      const storedRuns = params.snapshotStore.listRuns(
        locationKey,
        "hungaromet",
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
            ? `HungaroMet fetch failed: ${err.message}`
            : "HungaroMet fetch failed.",
      };
    }
  },
};
