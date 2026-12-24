import type { Granularity, MetricCategory, MetricKey, UnitSystem } from "./types";

export type MeasurementGroupId =
  | "temperature"
  | "liquid_precip"
  | "snowfall"
  | "wind_speed"
  | "wind_direction"
  | "percentage"
  | "pressure"
  | "visibility"
  | "uv_index"
  | "radiation";

export interface MetricDefinition {
  key: MetricKey;
  label: string;
  shortLabel: string;
  category: MetricCategory;
  /** Physical measurement group used to combine metrics with the same unit onto one chart. */
  measurementGroup: MeasurementGroupId;
  /** Distinct stroke/bar color when multiple metrics share a chart. */
  seriesColor: string;
  chartStyle: "line" | "bar" | "area";
  metricUnit: string;
  imperialUnit: string;
  decimals: number;
  availableIn: Granularity[];
  description: string;
  domain?: [number, number];
  /** Whether values are strictly non-negative (clamps chart axis to >= 0). */
  nonNegative?: boolean;
}

export const METRIC_DEFINITIONS: Record<MetricKey, MetricDefinition> = {
  temperature_2m: {
    key: "temperature_2m",
    label: "Air Temperature (2m)",
    shortLabel: "Temp",
    category: "thermal",
    measurementGroup: "temperature",
    seriesColor: "#0284c7",
    chartStyle: "line",
    metricUnit: "°C",
    imperialUnit: "°F",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "2-meter air temperature (daily mean in daily view).",
  },
  temperature_2m_max: {
    key: "temperature_2m_max",
    label: "Daily High Temperature",
    shortLabel: "High Temp",
    category: "thermal",
    measurementGroup: "temperature",
    seriesColor: "#ef4444",
    chartStyle: "line",
    metricUnit: "°C",
    imperialUnit: "°F",
    decimals: 1,
    availableIn: ["daily"],
    description: "Maximum 2-meter air temperature forecasted for the day.",
  },
  temperature_2m_min: {
    key: "temperature_2m_min",
    label: "Daily Low Temperature",
    shortLabel: "Low Temp",
    category: "thermal",
    measurementGroup: "temperature",
    seriesColor: "#0891b2",
    chartStyle: "line",
    metricUnit: "°C",
    imperialUnit: "°F",
    decimals: 1,
    availableIn: ["daily"],
    description: "Minimum 2-meter air temperature forecasted for the day.",
  },
  apparent_temperature: {
    key: "apparent_temperature",
    label: "Feels-Like Temperature",
    shortLabel: "Feels Like",
    category: "thermal",
    measurementGroup: "temperature",
    seriesColor: "#8b5cf6",
    chartStyle: "line",
    metricUnit: "°C",
    imperialUnit: "°F",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Perceived temperature combining wind chill, humidity, and solar load.",
  },
  dew_point_2m: {
    key: "dew_point_2m",
    label: "Dew Point (2m)",
    shortLabel: "Dew Point",
    category: "thermal",
    measurementGroup: "temperature",
    seriesColor: "#10b981",
    chartStyle: "line",
    metricUnit: "°C",
    imperialUnit: "°F",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Temperature at which air saturates and condensation begins.",
  },
  precipitation: {
    key: "precipitation",
    label: "Total Precipitation",
    shortLabel: "Precip",
    category: "precipitation",
    measurementGroup: "liquid_precip",
    seriesColor: "#0284c7",
    chartStyle: "bar",
    metricUnit: "mm",
    imperialUnit: "in",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Total liquid-equivalent precipitation (rain + showers + snow).",
    nonNegative: true,
  },
  precipitation_probability: {
    key: "precipitation_probability",
    label: "Precipitation Probability",
    shortLabel: "Precip Prob",
    category: "precipitation",
    measurementGroup: "percentage",
    seriesColor: "#0284c7",
    chartStyle: "area",
    metricUnit: "%",
    imperialUnit: "%",
    decimals: 0,
    availableIn: ["daily", "hourly"],
    description: "Probability of measurable precipitation during the interval.",
    domain: [0, 100],
    nonNegative: true,
  },
  rain: {
    key: "rain",
    label: "Rain Volume",
    shortLabel: "Rain",
    category: "precipitation",
    measurementGroup: "liquid_precip",
    seriesColor: "#0d9488",
    chartStyle: "bar",
    metricUnit: "mm",
    imperialUnit: "in",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Liquid rain volume excluding snow.",
    nonNegative: true,
  },
  snowfall: {
    key: "snowfall",
    label: "Snowfall",
    shortLabel: "Snow",
    category: "precipitation",
    measurementGroup: "snowfall",
    seriesColor: "#6366f1",
    chartStyle: "bar",
    metricUnit: "cm",
    imperialUnit: "in",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Accumulated snowfall depth.",
    nonNegative: true,
  },
  wind_speed_10m: {
    key: "wind_speed_10m",
    label: "Wind Speed (10m)",
    shortLabel: "Wind",
    category: "wind",
    measurementGroup: "wind_speed",
    seriesColor: "#0284c7",
    chartStyle: "line",
    metricUnit: "km/h",
    imperialUnit: "mph",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Sustained wind speed at 10 meters above ground (daily max in daily view).",
    nonNegative: true,
  },
  wind_gusts_10m: {
    key: "wind_gusts_10m",
    label: "Wind Gusts (10m)",
    shortLabel: "Gusts",
    category: "wind",
    measurementGroup: "wind_speed",
    seriesColor: "#f97316",
    chartStyle: "line",
    metricUnit: "km/h",
    imperialUnit: "mph",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Peak wind gust speed at 10 meters above ground.",
    nonNegative: true,
  },
  wind_direction_10m: {
    key: "wind_direction_10m",
    label: "Wind Direction (10m)",
    shortLabel: "Wind Dir",
    category: "wind",
    measurementGroup: "wind_direction",
    seriesColor: "#0d9488",
    chartStyle: "line",
    metricUnit: "°",
    imperialUnit: "°",
    decimals: 0,
    availableIn: ["daily", "hourly"],
    description: "Meteorological wind direction (0° = North, 90° = East, 180° = South).",
    domain: [0, 360],
    nonNegative: true,
  },
  relative_humidity_2m: {
    key: "relative_humidity_2m",
    label: "Relative Humidity",
    shortLabel: "Humidity",
    category: "atmosphere",
    measurementGroup: "percentage",
    seriesColor: "#10b981",
    chartStyle: "area",
    metricUnit: "%",
    imperialUnit: "%",
    decimals: 0,
    availableIn: ["daily", "hourly"],
    description: "Relative air humidity at 2 meters.",
    domain: [0, 100],
    nonNegative: true,
  },
  cloud_cover: {
    key: "cloud_cover",
    label: "Total Cloud Cover",
    shortLabel: "Clouds",
    category: "atmosphere",
    measurementGroup: "percentage",
    seriesColor: "#64748b",
    chartStyle: "area",
    metricUnit: "%",
    imperialUnit: "%",
    decimals: 0,
    availableIn: ["daily", "hourly"],
    description: "Fraction of sky obscured by clouds.",
    domain: [0, 100],
    nonNegative: true,
  },
  cloud_cover_low: {
    key: "cloud_cover_low",
    label: "Low Cloud Cover",
    shortLabel: "Low Clouds",
    category: "atmosphere",
    measurementGroup: "percentage",
    seriesColor: "#f59e0b",
    chartStyle: "area",
    metricUnit: "%",
    imperialUnit: "%",
    decimals: 0,
    availableIn: ["hourly"],
    description: "Cloud fraction below ~3 km altitude.",
    domain: [0, 100],
    nonNegative: true,
  },
  cloud_cover_mid: {
    key: "cloud_cover_mid",
    label: "Mid Cloud Cover",
    shortLabel: "Mid Clouds",
    category: "atmosphere",
    measurementGroup: "percentage",
    seriesColor: "#8b5cf6",
    chartStyle: "area",
    metricUnit: "%",
    imperialUnit: "%",
    decimals: 0,
    availableIn: ["hourly"],
    description: "Cloud fraction between ~3 km and ~8 km altitude.",
    domain: [0, 100],
    nonNegative: true,
  },
  cloud_cover_high: {
    key: "cloud_cover_high",
    label: "High Cloud Cover",
    shortLabel: "High Clouds",
    category: "atmosphere",
    measurementGroup: "percentage",
    seriesColor: "#06b6d4",
    chartStyle: "area",
    metricUnit: "%",
    imperialUnit: "%",
    decimals: 0,
    availableIn: ["hourly"],
    description: "Cloud fraction above ~8 km altitude.",
    domain: [0, 100],
    nonNegative: true,
  },
  surface_pressure: {
    key: "surface_pressure",
    label: "Surface Pressure",
    shortLabel: "Pressure",
    category: "atmosphere",
    measurementGroup: "pressure",
    seriesColor: "#7c3aed",
    chartStyle: "line",
    metricUnit: "hPa",
    imperialUnit: "inHg",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Atmospheric barometric pressure.",
  },
  visibility: {
    key: "visibility",
    label: "Visibility",
    shortLabel: "Visibility",
    category: "atmosphere",
    measurementGroup: "visibility",
    seriesColor: "#0ea5e9",
    chartStyle: "line",
    metricUnit: "km",
    imperialUnit: "mi",
    decimals: 1,
    availableIn: ["hourly"],
    description: "Horizontal atmospheric visibility distance.",
    nonNegative: true,
  },
  uv_index: {
    key: "uv_index",
    label: "UV Index",
    shortLabel: "UV",
    category: "radiation",
    measurementGroup: "uv_index",
    seriesColor: "#eab308",
    chartStyle: "area",
    metricUnit: "UV",
    imperialUnit: "UV",
    decimals: 1,
    availableIn: ["daily", "hourly"],
    description: "Peak solar ultraviolet radiation index.",
    nonNegative: true,
  },
  shortwave_radiation: {
    key: "shortwave_radiation",
    label: "Solar Radiation",
    shortLabel: "Solar",
    category: "radiation",
    measurementGroup: "radiation",
    seriesColor: "#f59e0b",
    chartStyle: "area",
    metricUnit: "W/m²",
    imperialUnit: "W/m²",
    decimals: 0,
    availableIn: ["daily", "hourly"],
    description: "Global horizontal shortwave solar irradiance.",
    nonNegative: true,
  },
};

export const ALL_METRIC_KEYS = Object.keys(METRIC_DEFINITIONS) as MetricKey[];

export const METRIC_CATEGORY_LABELS: Record<MetricCategory, string> = {
  thermal: "Thermal",
  precipitation: "Precipitation",
  wind: "Wind",
  atmosphere: "Atmosphere & Sky",
  radiation: "Radiation & UV",
};

export interface MetricPreset {
  id: string;
  label: string;
  metrics: Record<Granularity, MetricKey[]>;
}

export const METRIC_PRESETS: MetricPreset[] = [
  {
    id: "core",
    label: "Core",
    metrics: {
      daily: [
        "temperature_2m_max",
        "temperature_2m_min",
        "precipitation",
        "wind_speed_10m",
      ],
      hourly: [
        "temperature_2m",
        "precipitation",
        "wind_speed_10m",
        "surface_pressure",
      ],
    },
  },
  {
    id: "thermal",
    label: "All Temps",
    metrics: {
      daily: [
        "temperature_2m_max",
        "temperature_2m",
        "temperature_2m_min",
        "apparent_temperature",
        "dew_point_2m",
      ],
      hourly: [
        "temperature_2m",
        "apparent_temperature",
        "dew_point_2m",
      ],
    },
  },
  {
    id: "precipitation",
    label: "Precipitation",
    metrics: {
      daily: ["precipitation", "precipitation_probability", "rain", "snowfall"],
      hourly: ["precipitation", "precipitation_probability", "rain", "snowfall"],
    },
  },
  {
    id: "wind",
    label: "Wind",
    metrics: {
      daily: ["wind_speed_10m", "wind_gusts_10m", "wind_direction_10m"],
      hourly: ["wind_speed_10m", "wind_gusts_10m", "wind_direction_10m"],
    },
  },
  {
    id: "atmosphere",
    label: "Atmosphere",
    metrics: {
      daily: ["surface_pressure", "relative_humidity_2m", "cloud_cover", "dew_point_2m"],
      hourly: [
        "surface_pressure",
        "relative_humidity_2m",
        "cloud_cover",
        "dew_point_2m",
        "visibility",
      ],
    },
  },
  {
    id: "radiation",
    label: "Solar & UV",
    metrics: {
      daily: ["shortwave_radiation", "uv_index", "cloud_cover"],
      hourly: ["shortwave_radiation", "uv_index", "cloud_cover"],
    },
  },
];

export function getMetricsForGranularity(granularity: Granularity): MetricDefinition[] {
  return ALL_METRIC_KEYS.map((key) => METRIC_DEFINITIONS[key]).filter((def) =>
    def.availableIn.includes(granularity)
  );
}

export function getDefaultMetrics(granularity: Granularity): MetricKey[] {
  return METRIC_PRESETS[0].metrics[granularity];
}

export function getMetricUnit(key: MetricKey, units: UnitSystem): string {
  const def = METRIC_DEFINITIONS[key];
  return units === "imperial" ? def.imperialUnit : def.metricUnit;
}

const TEMP_KEYS = new Set<MetricKey>([
  "temperature_2m",
  "temperature_2m_max",
  "temperature_2m_min",
  "apparent_temperature",
  "dew_point_2m",
]);

export function convertMetricValue(
  key: MetricKey,
  value: number | null | undefined,
  units: UnitSystem
): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return null;
  }
  if (units === "metric") {
    return value;
  }
  if (TEMP_KEYS.has(key)) {
    return (value * 9) / 5 + 32;
  }
  switch (key) {
    case "precipitation":
    case "rain":
      return value / 25.4;
    case "snowfall":
      return value / 2.54;
    case "wind_speed_10m":
    case "wind_gusts_10m":
      return value * 0.621371;
    case "surface_pressure":
      return value * 0.029529983;
    case "visibility":
      return value * 0.621371;
    default:
      return value;
  }
}

/**
 * Converts a delta/difference between two measurements of a metric.
 * Unlike absolute temperatures, temperature deltas scale by 9/5 without +32.
 */
export function convertMetricDelta(
  key: MetricKey,
  delta: number | null | undefined,
  units: UnitSystem
): number | null {
  if (delta === null || delta === undefined || Number.isNaN(delta)) {
    return null;
  }
  if (units === "metric") {
    return delta;
  }
  if (TEMP_KEYS.has(key)) {
    return (delta * 9) / 5;
  }
  return convertMetricValue(key, delta, units);
}

export function formatMetricValue(
  key: MetricKey,
  value: number | null | undefined,
  units: UnitSystem,
  includeUnit = true
): string {
  const converted = convertMetricValue(key, value, units);
  if (converted === null) return "—";
  const def = METRIC_DEFINITIONS[key];
  const decimals =
    units === "imperial" && (key === "precipitation" || key === "rain" || key === "surface_pressure")
      ? 2
      : def.decimals;
  const formatted = converted.toFixed(decimals);
  return includeUnit ? `${formatted} ${getMetricUnit(key, units)}` : formatted;
}

export function formatMetricDelta(
  key: MetricKey,
  delta: number | null | undefined,
  units: UnitSystem,
  includeUnit = true
): string {
  const converted = convertMetricDelta(key, delta, units);
  if (converted === null) return "—";
  const def = METRIC_DEFINITIONS[key];
  const decimals =
    units === "imperial" && (key === "precipitation" || key === "rain" || key === "surface_pressure")
      ? 2
      : def.decimals;
  const sign = converted > 0.0001 ? "+" : "";
  const formatted = `${sign}${converted.toFixed(decimals)}`;
  return includeUnit ? `${formatted} ${getMetricUnit(key, units)}` : formatted;
}

export interface MetricChartGroup {
  id: string;
  measurementGroup: MeasurementGroupId;
  title: string;
  description: string;
  metrics: MetricKey[];
  primaryMetric: MetricKey;
  chartStyle: "line" | "bar" | "area";
  domain?: [number, number];
  nonNegative?: boolean;
  decimals: number;
}

const GROUP_TITLES: Record<MeasurementGroupId, string> = {
  temperature: "Temperature",
  liquid_precip: "Precipitation (Liquid)",
  snowfall: "Snowfall",
  wind_speed: "Wind Speed & Gusts",
  wind_direction: "Wind Direction",
  percentage: "Sky, Humidity & Precip Probability",
  pressure: "Surface Pressure",
  visibility: "Visibility",
  uv_index: "UV Index",
  radiation: "Solar Radiation",
};

const CLOUD_KEYS = new Set<MetricKey>([
  "cloud_cover",
  "cloud_cover_low",
  "cloud_cover_mid",
  "cloud_cover_high",
]);

/**
 * Groups selected metrics that resolve into the same physical measurement onto a
 * single shared chart (e.g. Air Temp, Feels-Like, Min Temp, Max Temp, Dew Point -> Temperature).
 * Preserves the user's first-seen order. When `combineSameMeasurement` is false,
 * returns one chart group per metric.
 */
export function groupMetricsForCharts(
  activeMetrics: MetricKey[],
  combineSameMeasurement = true
): MetricChartGroup[] {
  if (!combineSameMeasurement) {
    return activeMetrics.map((key) => {
      const def = METRIC_DEFINITIONS[key];
      return {
        id: key,
        measurementGroup: def.measurementGroup,
        title: def.label,
        description: def.description,
        metrics: [key],
        primaryMetric: key,
        chartStyle: def.chartStyle,
        domain: def.domain,
        nonNegative: def.nonNegative,
        decimals: def.decimals,
      };
    });
  }

  const orderedGroups: MeasurementGroupId[] = [];
  const buckets = new Map<MeasurementGroupId, MetricKey[]>();

  for (const key of activeMetrics) {
    const def = METRIC_DEFINITIONS[key];
    if (!def) continue;
    const existing = buckets.get(def.measurementGroup);
    if (existing) {
      if (!existing.includes(key)) {
        existing.push(key);
      }
    } else {
      orderedGroups.push(def.measurementGroup);
      buckets.set(def.measurementGroup, [key]);
    }
  }

  return orderedGroups.map((groupId) => {
    const metrics = buckets.get(groupId)!;
    const primaryKey = metrics[0];
    const primaryDef = METRIC_DEFINITIONS[primaryKey];

    if (metrics.length === 1) {
      return {
        id: primaryKey,
        measurementGroup: groupId,
        title: primaryDef.label,
        description: primaryDef.description,
        metrics,
        primaryMetric: primaryKey,
        chartStyle: primaryDef.chartStyle,
        domain: primaryDef.domain,
        nonNegative: primaryDef.nonNegative,
        decimals: primaryDef.decimals,
      };
    }

    const allClouds = metrics.every((m) => CLOUD_KEYS.has(m));
    const title =
      groupId === "percentage" && allClouds
        ? "Cloud Cover"
        : GROUP_TITLES[groupId];

    const names = metrics.map((m) => METRIC_DEFINITIONS[m].shortLabel).join(", ");
    const allNonNeg = metrics.every((m) => METRIC_DEFINITIONS[m].nonNegative);
    const sharedDomain = metrics.every(
      (m) =>
        METRIC_DEFINITIONS[m].domain?.[0] === primaryDef.domain?.[0] &&
        METRIC_DEFINITIONS[m].domain?.[1] === primaryDef.domain?.[1]
    )
      ? primaryDef.domain
      : undefined;

    return {
      id: `group-${groupId}`,
      measurementGroup: groupId,
      title,
      description: `Combined on shared scale: ${names}`,
      metrics,
      primaryMetric: primaryKey,
      chartStyle: primaryDef.chartStyle,
      domain: sharedDomain,
      nonNegative: allNonNeg,
      decimals: Math.max(...metrics.map((m) => METRIC_DEFINITIONS[m].decimals)),
    };
  });
}
