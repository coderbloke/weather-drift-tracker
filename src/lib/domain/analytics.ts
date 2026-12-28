import type {
  DriftStats,
  ForecastRun,
  MetricKey,
  VolatilityPoint,
  WeatherDataPoint,
} from "./types";

function indexPoints(points: WeatherDataPoint[]): Map<string, WeatherDataPoint> {
  const map = new Map<string, WeatherDataPoint>();
  for (const pt of points) {
    map.set(pt.time, pt);
  }
  return map;
}

/**
 * Selects the run in `runs` whose `leadDays` is closest to `targetLeadDays`.
 * Returns null if `runs` is empty.
 */
export function selectClosestRun(
  runs: ForecastRun[],
  targetLeadDays: number
): ForecastRun | null {
  if (runs.length === 0) return null;
  let best = runs[0];
  let bestDiff = Math.abs(best.leadDays - targetLeadDays);
  for (let i = 1; i < runs.length; i++) {
    const diff = Math.abs(runs[i].leadDays - targetLeadDays);
    if (diff < bestDiff) {
      best = runs[i];
      bestDiff = diff;
    }
  }
  return best;
}

/**
 * Selects the most recent run that had already been issued as of `targetLeadDays`
 * (i.e., smallest `run.leadDays >= targetLeadDays`). Falls back to the oldest
 * available run if `targetLeadDays` is older than all runs.
 */
export function selectRunAsOf(
  runs: ForecastRun[],
  targetLeadDays: number
): ForecastRun | null {
  if (runs.length === 0) return null;
  if (targetLeadDays <= 0.001) {
    return selectClosestRun(runs, 0);
  }
  const EPS = 0.005; // ~7 minutes tolerance
  let bestOlder: ForecastRun | null = null;
  let oldest: ForecastRun = runs[0];

  for (const run of runs) {
    if (run.leadDays > oldest.leadDays) {
      oldest = run;
    }
    if (run.leadDays >= targetLeadDays - EPS) {
      if (!bestOlder || run.leadDays < bestOlder.leadDays) {
        bestOlder = run;
      }
    }
  }

  return bestOlder ?? oldest;
}

/**
 * Returns the latest (smallest leadDays) run for a provider.
 */
export function selectLatestRun(runs: ForecastRun[]): ForecastRun | null {
  return selectClosestRun(runs, 0);
}

/**
 * Computes forecast drift (Latest - Scrubbed) and retrospective accuracy
 * (Scrubbed vs Observed Actuals) for a single metric.
 */
export function computeRunDriftStats(
  scrubbedRun: ForecastRun | null,
  latestRun: ForecastRun | null,
  observedPoints: WeatherDataPoint[],
  metricKey: MetricKey,
  allowedTimes?: Set<string>
): DriftStats {
  if (!scrubbedRun || !latestRun) {
    return {
      metricKey,
      avgShiftFromScrubbed: null,
      biggestFlip: null,
      maeVsActual: null,
      biasVsActual: null,
      latestMaeVsActual: null,
      overlapCount: 0,
      actualCount: 0,
    };
  }

  const scrubbedMap = indexPoints(scrubbedRun.points);
  const latestMap = indexPoints(latestRun.points);
  const observedMap = indexPoints(observedPoints);

  let shiftSum = 0;
  let overlapCount = 0;
  let biggestFlip: DriftStats["biggestFlip"] = null;

  for (const [time, scrubbedPt] of scrubbedMap.entries()) {
    if (allowedTimes && !allowedTimes.has(time)) continue;
    const latestPt = latestMap.get(time);
    const sVal = scrubbedPt.values[metricKey];
    const lVal = latestPt?.values[metricKey];
    if (typeof sVal === "number" && typeof lVal === "number") {
      const shift = lVal - sVal;
      shiftSum += shift;
      overlapCount++;
      if (!biggestFlip || Math.abs(shift) > Math.abs(biggestFlip.shift)) {
        biggestFlip = {
          time,
          shift,
          scrubbedValue: sVal,
          latestValue: lVal,
        };
      }
    }
  }

  let absErrSum = 0;
  let signedErrSum = 0;
  let actualCount = 0;
  let latestAbsErrSum = 0;
  let latestActualCount = 0;

  for (const [time, obsPt] of observedMap.entries()) {
    if (allowedTimes && !allowedTimes.has(time)) continue;
    const actualVal = obsPt.values[metricKey];
    if (typeof actualVal !== "number") continue;

    const scrubbedVal = scrubbedMap.get(time)?.values[metricKey];
    if (typeof scrubbedVal === "number") {
      const err = scrubbedVal - actualVal;
      absErrSum += Math.abs(err);
      signedErrSum += err;
      actualCount++;
    }

    const latestVal = latestMap.get(time)?.values[metricKey];
    if (typeof latestVal === "number") {
      latestAbsErrSum += Math.abs(latestVal - actualVal);
      latestActualCount++;
    }
  }

  return {
    metricKey,
    avgShiftFromScrubbed: overlapCount > 0 ? shiftSum / overlapCount : null,
    biggestFlip,
    maeVsActual: actualCount > 0 ? absErrSum / actualCount : null,
    biasVsActual: actualCount > 0 ? signedErrSum / actualCount : null,
    latestMaeVsActual:
      latestActualCount > 0 ? latestAbsErrSum / latestActualCount : null,
    overlapCount,
    actualCount,
  };
}

/**
 * Computes per-timestamp spread and standard deviation across a provider's runs,
 * quantifying how volatile predictions have been for each day or hour.
 */
export function computeRunVolatility(
  runs: ForecastRun[],
  timelineTimes: string[],
  metricKey: MetricKey
): VolatilityPoint[] {
  const runMaps = runs.map((run) => indexPoints(run.points));

  return timelineTimes.map((time) => {
    const samples: number[] = [];
    for (const map of runMaps) {
      const v = map.get(time)?.values[metricKey];
      if (typeof v === "number" && !Number.isNaN(v)) {
        samples.push(v);
      }
    }
    if (samples.length === 0) {
      return { time, min: null, max: null, spread: null, stdDev: null, runCount: 0 };
    }
    let min = samples[0];
    let max = samples[0];
    let sum = 0;
    for (const s of samples) {
      if (s < min) min = s;
      if (s > max) max = s;
      sum += s;
    }
    const mean = sum / samples.length;
    const variance =
      samples.reduce((acc, s) => acc + (s - mean) ** 2, 0) / samples.length;

    return {
      time,
      min,
      max,
      spread: max - min,
      stdDev: Math.sqrt(variance),
      runCount: samples.length,
    };
  });
}

/**
 * Computes an aggregate 0-100 stability score from volatility spread relative
 * to a metric's expected noise scale. Higher = more consistent predictions.
 */
export function computeStabilityScore(
  volatility: VolatilityPoint[],
  metricKey: MetricKey
): number | null {
  const valid = volatility.filter(
    (v) => v.spread !== null && v.runCount >= 2
  ) as Array<VolatilityPoint & { spread: number }>;
  if (valid.length === 0) return null;

  const avgSpread =
    valid.reduce((acc, pt) => acc + pt.spread, 0) / valid.length;

  // Characteristic "high-volatility" spread thresholds (in metric units)
  const scaleByMetric: Partial<Record<MetricKey, number>> = {
    temperature_2m: 8,
    temperature_2m_max: 8,
    temperature_2m_min: 8,
    apparent_temperature: 9,
    dew_point_2m: 7,
    precipitation: 15,
    rain: 15,
    snowfall: 10,
    precipitation_probability: 75,
    wind_speed_10m: 25,
    wind_gusts_10m: 35,
    wind_direction_10m: 180,
    relative_humidity_2m: 40,
    cloud_cover: 75,
    surface_pressure: 18,
    visibility: 15,
    uv_index: 4,
    shortwave_radiation: 250,
  };

  const scale = scaleByMetric[metricKey] ?? 10;
  const normalized = Math.max(0, Math.min(1, 1 - avgSpread / scale));
  return Math.round(normalized * 100);
}
