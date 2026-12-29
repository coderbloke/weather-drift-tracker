export type Granularity = "daily" | "hourly";

export type RulerMode = "fixed_now" | "as_of_cursor";

/** Supported step increments for sliding the time-travel ruler. */
export type RulerStep = "1h" | "3h" | "6h" | "12h" | "1d";

export type Locale = "en" | "hu";

export type UnitSystem = "metric" | "imperial";

export type ProviderId =
  | "open_meteo_best"
  | "open_meteo_ecmwf"
  | "open_meteo_gfs"
  | "open_meteo_icon"
  | "met_norway"
  | "hungaromet"
  | "hungaromet_odp"
  | "custom_db_skeleton";

export type MetricCategory =
  | "thermal"
  | "precipitation"
  | "wind"
  | "atmosphere"
  | "radiation";

export type MetricKey =
  | "temperature_2m"
  | "temperature_2m_max"
  | "temperature_2m_min"
  | "apparent_temperature"
  | "dew_point_2m"
  | "precipitation"
  | "rain"
  | "snowfall"
  | "precipitation_probability"
  | "wind_speed_10m"
  | "wind_gusts_10m"
  | "wind_direction_10m"
  | "relative_humidity_2m"
  | "cloud_cover"
  | "cloud_cover_low"
  | "cloud_cover_mid"
  | "cloud_cover_high"
  | "surface_pressure"
  | "visibility"
  | "uv_index"
  | "shortwave_radiation";

export interface LocationPoint {
  id: string;
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface WeatherDataPoint {
  /** ISO date "YYYY-MM-DD" for daily, or "YYYY-MM-DDTHH:00" for hourly */
  time: string;
  values: Partial<Record<MetricKey, number | null>>;
  weatherCode?: number | null;
}

export type RunSourceKind =
  | "live"
  | "previous_runs"
  | "single_run"
  | "sqlite_snapshot"
  | "skeleton_demo";

export interface ForecastRun {
  runId: string;
  label: string;
  providerId: ProviderId;
  /** Days before "now" when this forecast run was issued (0 = latest). */
  leadDays: number;
  issuedAt: string;
  sourceKind: RunSourceKind;
  points: WeatherDataPoint[];
}

export interface ProviderMetadata {
  providerId: ProviderId;
  name: string;
  shortName: string;
  color: string;
  description: string;
  supportsInstantHistory: boolean;
  isSkeleton?: boolean;
  supportedMetrics: Record<Granularity, MetricKey[]>;
}

export interface ProviderBundle {
  providerId: ProviderId;
  name: string;
  shortName: string;
  color: string;
  description: string;
  supportsInstantHistory: boolean;
  isSkeleton?: boolean;
  supportedMetrics: MetricKey[];
  /** Sorted oldest (highest leadDays) -> newest (leadDays = 0). */
  runs: ForecastRun[];
  snapshotCount: number;
  status: "ok" | "degraded" | "error";
  warning?: string;
}

export interface ForecastResponse {
  location: LocationPoint;
  granularity: Granularity;
  generatedAt: string;
  nowIso: string;
  /** Exact local current hour ("YYYY-MM-DDTHH:00") even in daily mode for hourly ruler stepping. */
  nowLocalHourIso: string;
  timezone: string;
  timelineTimes: string[];
  observed: WeatherDataPoint[];
  providers: ProviderBundle[];
  tracked: boolean;
  hourlyDayOffset: number;
  pastDays: number;
  forecastDays: number;
}

export interface TrackedLocationRecord {
  locationKey: string;
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  createdAt: string;
  lastPolledAt?: string | null;
  snapshotCount: number;
}

export interface SnapshotSummary {
  id: number;
  locationKey: string;
  providerId: ProviderId;
  granularity: Granularity;
  issuedAt: string;
  capturedAt: string;
  pointCount: number;
}

export interface DriftStats {
  metricKey: MetricKey;
  /** Mean (latest - scrubbed) across overlapping forecast timestamps. */
  avgShiftFromScrubbed: number | null;
  /** Largest absolute shift (latest - scrubbed) at a single timestamp. */
  biggestFlip: {
    time: string;
    shift: number;
    scrubbedValue: number;
    latestValue: number;
  } | null;
  /** Mean Absolute Error vs observed actuals over past timestamps. */
  maeVsActual: number | null;
  /** Mean signed error (scrubbed - actual) over past timestamps. */
  biasVsActual: number | null;
  /** Mean Absolute Error of latest run vs actuals (for comparison). */
  latestMaeVsActual: number | null;
  overlapCount: number;
  actualCount: number;
}

export interface VolatilityPoint {
  time: string;
  min: number | null;
  max: number | null;
  spread: number | null;
  stdDev: number | null;
  runCount: number;
}
