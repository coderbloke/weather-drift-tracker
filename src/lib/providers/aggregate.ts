import type { MetricKey, WeatherDataPoint } from "@/lib/domain/types";

const SUM_METRICS = new Set<MetricKey>(["precipitation", "rain", "snowfall"]);

const MAX_METRICS = new Set<MetricKey>([
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "uv_index",
]);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function circularMeanDegrees(angles: number[]): number | null {
  if (angles.length === 0) return null;
  let sinSum = 0;
  let cosSum = 0;
  for (const deg of angles) {
    const rad = (deg * Math.PI) / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
  }
  if (Math.abs(sinSum) < 1e-6 && Math.abs(cosSum) < 1e-6) return null;
  const meanRad = Math.atan2(sinSum / angles.length, cosSum / angles.length);
  const meanDeg = ((meanRad * 180) / Math.PI + 360) % 360;
  return Math.round(meanDeg);
}

/**
 * Aggregates hourly `WeatherDataPoint` entries into daily points keyed by "YYYY-MM-DD".
 * Computes daily temperature min/max/mean, accumulated precipitation/rain/snow,
 * peak winds/UV/precip probability, circular mean wind direction, and means for atmospheric fields.
 */
export function aggregateHourlyToDaily(
  hourlyPoints: WeatherDataPoint[]
): WeatherDataPoint[] {
  const byDay = new Map<string, WeatherDataPoint[]>();

  for (const pt of hourlyPoints) {
    const dayKey = pt.time.slice(0, 10);
    const bucket = byDay.get(dayKey);
    if (bucket) {
      bucket.push(pt);
    } else {
      byDay.set(dayKey, [pt]);
    }
  }

  const dailyPoints: WeatherDataPoint[] = [];

  for (const [day, pts] of Array.from(byDay.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  )) {
    const metricBuckets = new Map<MetricKey, number[]>();

    for (const pt of pts) {
      for (const [rawKey, val] of Object.entries(pt.values)) {
        if (typeof val !== "number" || Number.isNaN(val)) continue;
        const key = rawKey as MetricKey;
        const arr = metricBuckets.get(key);
        if (arr) {
          arr.push(val);
        } else {
          metricBuckets.set(key, [val]);
        }
      }
    }

    const values: Partial<Record<MetricKey, number | null>> = {};

    for (const [key, vals] of metricBuckets.entries()) {
      if (vals.length === 0) continue;

      if (key === "temperature_2m") {
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
        values.temperature_2m = round2(mean);
        values.temperature_2m_max = round2(max);
        values.temperature_2m_min = round2(min);
      } else if (key === "wind_direction_10m") {
        values.wind_direction_10m = circularMeanDegrees(vals);
      } else if (SUM_METRICS.has(key)) {
        values[key] = round2(vals.reduce((a, b) => a + b, 0));
      } else if (MAX_METRICS.has(key)) {
        values[key] = round2(Math.max(...vals));
      } else {
        values[key] = round2(vals.reduce((a, b) => a + b, 0) / vals.length);
      }
    }

    // Preserve explicit daily max/min if present without hourly temp
    const maxVals = metricBuckets.get("temperature_2m_max");
    if (maxVals && maxVals.length > 0) {
      values.temperature_2m_max = round2(Math.max(...maxVals));
    }
    const minVals = metricBuckets.get("temperature_2m_min");
    if (minVals && minVals.length > 0) {
      values.temperature_2m_min = round2(Math.min(...minVals));
    }

    dailyPoints.push({
      time: day,
      values,
    });
  }

  return dailyPoints;
}

/**
 * Slices an hourly series to a 72-hour (3-day) window anchored around today + dayOffset.
 * Uses local ISO date strings ("YYYY-MM-DDTHH:00") so timezone alignment is preserved.
 */
export function sliceHourlyWindow(
  hourlyPoints: WeatherDataPoint[],
  nowIso: string,
  dayOffset = 0,
  windowHours = 72
): WeatherDataPoint[] {
  if (hourlyPoints.length === 0) return [];
  const todayDateStr = nowIso.slice(0, 10);
  const baseMidnightMs = Date.parse(`${todayDateStr}T00:00:00Z`);
  if (Number.isNaN(baseMidnightMs)) return hourlyPoints.slice(0, windowHours);

  // Default dayOffset = 0 shows [yesterday 00:00 .. tomorrow+1 23:00] (1 past day + 2 future days)
  const startMs = baseMidnightMs + (dayOffset - 1) * 24 * 60 * 60 * 1000;
  const endMs = startMs + windowHours * 60 * 60 * 1000;

  return hourlyPoints.filter((pt) => {
    const ptMs = Date.parse(`${pt.time.slice(0, 16)}:00Z`);
    if (Number.isNaN(ptMs)) return false;
    return ptMs >= startMs && ptMs < endMs;
  });
}

/**
 * Slices an hourly series to cover [now - pastDays .. now + forecastDays] so the
 * client can adjust duration before/after cursor and scrub in As-Of mode without refetching.
 */
export function sliceHourlyRange(
  hourlyPoints: WeatherDataPoint[],
  nowIso: string,
  pastDays: number,
  forecastDays: number
): WeatherDataPoint[] {
  if (hourlyPoints.length === 0) return [];
  const todayDateStr = nowIso.slice(0, 10);
  const baseMidnightMs = Date.parse(`${todayDateStr}T00:00:00Z`);
  if (Number.isNaN(baseMidnightMs)) return hourlyPoints;

  const startMs = baseMidnightMs - pastDays * 24 * 60 * 60 * 1000;
  const endMs = baseMidnightMs + (forecastDays + 1) * 24 * 60 * 60 * 1000;

  return hourlyPoints.filter((pt) => {
    const ptMs = Date.parse(`${pt.time.slice(0, 16)}:00Z`);
    if (Number.isNaN(ptMs)) return false;
    return ptMs >= startMs && ptMs < endMs;
  });
}
