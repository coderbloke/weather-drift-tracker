import { makeLocationKey } from "@/lib/domain/locations";
import type {
  ForecastRun,
  Granularity,
  LocationPoint,
  MetricKey,
  ProviderBundle,
  ProviderId,
  ProviderMetadata,
  SnapshotSummary,
  TrackedLocationRecord,
  WeatherDataPoint,
} from "@/lib/domain/types";
import type { SaveSnapshotInput, SnapshotStore } from "@/lib/storage/types";
import { aggregateHourlyToDaily, sliceHourlyRange } from "./aggregate";
import type { ProviderFetchParams, WeatherProvider } from "./types";

const SKELETON_HOURLY_METRICS: MetricKey[] = [
  "temperature_2m",
  "apparent_temperature",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "relative_humidity_2m",
  "cloud_cover",
  "surface_pressure",
];

const SKELETON_DAILY_METRICS: MetricKey[] = [
  "temperature_2m_max",
  "temperature_2m_min",
  "temperature_2m",
  "apparent_temperature",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "relative_humidity_2m",
  "cloud_cover",
  "surface_pressure",
];

export interface CustomDbConnectorConfig {
  /** Future connection URL (e.g. Postgres / TimescaleDB / internal REST collector). */
  endpointUrl?: string;
  /** Optional API token for your future polling backend. */
  apiKey?: string;
}

/**
 * CustomDatabaseConnector (Demo Extension / Skeleton)
 * ---------------------------------------------------
 * Ready-to-implement template for plugging in your own scheduled polling and
 * database storage backend (e.g. PostgreSQL/TimescaleDB, ClickHouse, or a
 * custom REST/gRPC snapshot service).
 *
 * Integration points to implement later:
 *   1. `fetchHistoricalRunsFromRemoteDb(...)` -> query persisted runs by lat/lon & granularity
 *   2. `writeSnapshotToRemoteDb(...)`        -> write newly polled forecasts into your DB
 *   3. Configure `CUSTOM_WEATHER_DB_URL` and `CUSTOM_WEATHER_DB_API_KEY` in `.env.local`
 *
 * Out of the box, this connector checks the local SQLite store for any rows
 * saved under `providerId = "custom_db_skeleton"`, and if none exist yet, emits
 * a deterministic synthetic demo evolution series (`D-7`, `D-4`, `D-2`, `D-0`)
 * so you can test the multi-source scrubber UI end-to-end immediately.
 */
export class CustomDatabaseConnector implements WeatherProvider, SnapshotStore {
  readonly config: CustomDbConnectorConfig;

  readonly metadata: ProviderMetadata = {
    providerId: "custom_db_skeleton",
    name: "Custom DB Connector (Skeleton)",
    shortName: "Custom DB",
    color: "#e11d48",
    description:
      "Pluggable demo extension skeleton ready to connect to your own scheduled weather polling & database service.",
    supportsInstantHistory: true,
    isSkeleton: true,
    supportedMetrics: {
      daily: SKELETON_DAILY_METRICS,
      hourly: SKELETON_HOURLY_METRICS,
    },
  };

  constructor(config?: CustomDbConnectorConfig) {
    this.config = {
      endpointUrl: config?.endpointUrl ?? process.env.CUSTOM_WEATHER_DB_URL,
      apiKey: config?.apiKey ?? process.env.CUSTOM_WEATHER_DB_API_KEY,
    };
  }

  /**
   * TODO: Replace this stub with a real query against your external database
   * or snapshot API once `CUSTOM_WEATHER_DB_URL` is configured.
   */
  protected async fetchHistoricalRunsFromRemoteDb(
    location: LocationPoint,
    granularity: Granularity
  ): Promise<ForecastRun[] | null> {
    void location;
    void granularity;
    if (!this.config.endpointUrl) {
      return null;
    }
    // Example future implementation:
    // const res = await fetch(`${this.config.endpointUrl}/runs?lat=${location.latitude}&lon=${location.longitude}&granularity=${granularity}`, {
    //   headers: { Authorization: `Bearer ${this.config.apiKey ?? ""}` },
    // });
    // return (await res.json()) as ForecastRun[];
    return null;
  }

  async fetchTimeline(params: ProviderFetchParams): Promise<ProviderBundle> {
    const locationKey = makeLocationKey(
      params.location.latitude,
      params.location.longitude
    );

    // 1. Try external custom database if configured
    const remoteRuns = await this.fetchHistoricalRunsFromRemoteDb(
      params.location,
      params.granularity
    );
    if (remoteRuns && remoteRuns.length > 0) {
      return {
        providerId: this.metadata.providerId,
        name: this.metadata.name,
        shortName: this.metadata.shortName,
        color: this.metadata.color,
        description: this.metadata.description,
        supportsInstantHistory: true,
        isSkeleton: false,
        supportedMetrics: this.metadata.supportedMetrics[params.granularity],
        runs: remoteRuns,
        snapshotCount: remoteRuns.length,
        status: "ok",
      };
    }

    // 2. Check local SQLite store for any persisted custom snapshots
    const sqliteRuns = params.snapshotStore.listRuns(
      locationKey,
      "custom_db_skeleton",
      params.granularity,
      24
    );
    if (sqliteRuns.length > 0) {
      return {
        providerId: this.metadata.providerId,
        name: this.metadata.name,
        shortName: this.metadata.shortName,
        color: this.metadata.color,
        description: this.metadata.description,
        supportsInstantHistory: true,
        isSkeleton: true,
        supportedMetrics: this.metadata.supportedMetrics[params.granularity],
        runs: sqliteRuns,
        snapshotCount: sqliteRuns.length,
        status: "ok",
      };
    }

    // 3. Fallback: deterministic synthetic demo runs so the UI extension slot can be tested immediately
    const demoRuns = buildDeterministicDemoRuns(
      params.location,
      params.granularity,
      params.pastDays,
      params.forecastDays,
      params.hourlyDayOffset,
      params.nowLocalIso,
      params.rulerSpanHours,
      params.rulerStep
    );

    return {
      providerId: this.metadata.providerId,
      name: this.metadata.name,
      shortName: this.metadata.shortName,
      color: this.metadata.color,
      description: this.metadata.description,
      supportsInstantHistory: true,
      isSkeleton: true,
      supportedMetrics: this.metadata.supportedMetrics[params.granularity],
      runs: demoRuns,
      snapshotCount: 0,
      status: "ok",
      warning:
        "Skeleton demo mode: showing deterministic synthetic runs. Implement `CustomDatabaseConnector` in src/lib/providers/custom-db-skeleton.ts to connect your own polling DB.",
    };
  }

  // --- SnapshotStore skeleton methods (ready to wire to your own DB) ---

  saveSnapshot(input: SaveSnapshotInput): SnapshotSummary {
    void input;
    throw new Error(
      "CustomDatabaseConnector.saveSnapshot is not yet implemented. Configure your DB client in src/lib/providers/custom-db-skeleton.ts."
    );
  }

  listRuns(
    locationKey: string,
    providerId: ProviderId,
    granularity: Granularity
  ): ForecastRun[] {
    void locationKey;
    void providerId;
    void granularity;
    return [];
  }

  listSnapshotSummaries(): SnapshotSummary[] {
    return [];
  }

  countSnapshots(): number {
    return 0;
  }

  trackLocation(location: LocationPoint): TrackedLocationRecord {
    void location;
    throw new Error(
      "CustomDatabaseConnector.trackLocation is not yet implemented."
    );
  }

  untrackLocation(): void {
    // No-op in skeleton mode
  }

  isTracked(): boolean {
    return false;
  }

  listTrackedLocations(): TrackedLocationRecord[] {
    return [];
  }

  markLocationPolled(): void {
    // No-op in skeleton mode
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function buildDemoLeadHours(
  rulerSpanHours = 168,
  rulerStep?: string
): number[] {
  const maxHours = Math.max(24, Math.min(720, Math.round(rulerSpanHours)));
  const set = new Set<number>([0]);

  if (rulerStep === "1h") {
    // Hourly runs for the most recent 24h, 3h out to 72h, 6h out to 7d, daily beyond
    for (let h = 1; h <= Math.min(24, maxHours); h += 1) set.add(h);
    for (let h = 27; h <= Math.min(72, maxHours); h += 3) set.add(h);
    for (let h = 78; h <= Math.min(168, maxHours); h += 6) set.add(h);
    for (let h = 192; h <= maxHours; h += 24) set.add(h);
  } else if (rulerStep === "3h") {
    for (let h = 3; h <= Math.min(72, maxHours); h += 3) set.add(h);
    for (let h = 78; h <= Math.min(168, maxHours); h += 6) set.add(h);
    for (let h = 192; h <= maxHours; h += 24) set.add(h);
  } else if (rulerStep === "6h") {
    for (let h = 6; h <= Math.min(168, maxHours); h += 6) set.add(h);
    for (let h = 192; h <= maxHours; h += 24) set.add(h);
  } else if (rulerStep === "12h") {
    for (let h = 12; h <= Math.min(168, maxHours); h += 12) set.add(h);
    for (let h = 192; h <= maxHours; h += 24) set.add(h);
  } else {
    // Classic daily steps across the requested span
    const maxDays = Math.max(7, Math.ceil(maxHours / 24));
    for (let d = 1; d <= Math.min(7, maxDays); d++) set.add(d * 24);
    for (let d = 8; d <= maxDays; d += maxDays > 14 ? 2 : 1) set.add(d * 24);
    set.add(maxDays * 24);
  }

  return Array.from(set).sort((a, b) => b - a);
}

function buildDeterministicDemoRuns(
  location: LocationPoint,
  granularity: Granularity,
  pastDays: number,
  forecastDays: number,
  hourlyDayOffset: number,
  nowLocalIso: string,
  rulerSpanHours?: number,
  rulerStep?: string
): ForecastRun[] {
  const now = new Date();
  const todayLocal = nowLocalIso.slice(0, 10);
  const startMs =
    Date.parse(`${todayLocal}T00:00:00Z`) - pastDays * 24 * 60 * 60 * 1000;
  const totalHours = (pastDays + forecastDays) * 24;
  const latFactor = Math.cos((location.latitude * Math.PI) / 180) * 14;
  const seed = Math.abs(
    Math.sin(location.latitude * 12.9898 + location.longitude * 78.233)
  );

  const demoLeadHours = buildDemoLeadHours(rulerSpanHours, rulerStep);
  const nowIso = nowLocalIso;

  return demoLeadHours.map((leadHours) => {
    const lead = Math.round((leadHours / 24) * 10000) / 10000;
    const hourlyPoints: WeatherDataPoint[] = [];

    for (let h = 0; h < totalHours; h++) {
      const ts =
        new Date(startMs + h * 3600 * 1000).toISOString().slice(0, 13) + ":00";
      const dayPhase = ((h % 24) - 6) * ((2 * Math.PI) / 24);
      const synopticWave = Math.sin((h / 24 + seed * 3) * 0.65) * 4.5;
      // Introduce smooth, realistic forecast drift that shrinks as lead -> 0
      const driftOffset =
        Math.min(lead, 10) * 0.42 * Math.cos(h / 36 + seed * 5 + lead * 0.2);
      const temp = round1(
        latFactor - 2 + synopticWave + Math.sin(dayPhase) * 4.2 + driftOffset
      );

      const rainSignal = Math.sin(h / 18 + seed * 7 - lead * 0.12);
      const precip = rainSignal > 0.65 ? round1((rainSignal - 0.65) * 6.5) : 0;
      const precipProb = Math.min(
        100,
        Math.max(0, Math.round((rainSignal + 0.35) * 65))
      );
      const windSpeed = round1(
        11 + Math.abs(Math.sin(h / 14 + lead * 0.15)) * 18
      );
      const pressure = round1(1014 + Math.cos(h / 42 + lead * 0.08) * 11);
      const humidity = Math.min(
        98,
        Math.max(32, Math.round(68 - Math.sin(dayPhase) * 16 + precip * 4))
      );
      const clouds = Math.min(100, Math.max(5, Math.round(45 + rainSignal * 42)));

      hourlyPoints.push({
        time: ts,
        values: {
          temperature_2m: temp,
          apparent_temperature: round1(temp - windSpeed * 0.09),
          precipitation: precip,
          precipitation_probability: precipProb,
          wind_speed_10m: windSpeed,
          wind_gusts_10m: round1(windSpeed * 1.45),
          relative_humidity_2m: humidity,
          cloud_cover: clouds,
          surface_pressure: pressure,
        },
      });
    }

    void hourlyDayOffset;
    const points =
      granularity === "daily"
        ? aggregateHourlyToDaily(hourlyPoints)
        : sliceHourlyRange(hourlyPoints, nowIso, pastDays, forecastDays);

    const issuedAt = new Date(
      now.getTime() - leadHours * 3600 * 1000
    ).toISOString();

    const label =
      leadHours === 0
        ? "Demo Latest (D-0)"
        : leadHours < 24 || leadHours % 24 !== 0
          ? `Demo -${leadHours}h`
          : `Demo ${leadHours / 24}d ago (D-${leadHours / 24})`;

    return {
      runId: `demo-lead-h${leadHours}`,
      label,
      providerId: "custom_db_skeleton",
      leadDays: lead,
      issuedAt,
      sourceKind: "skeleton_demo",
      points,
    };
  });
}

export const customDbSkeletonProvider = new CustomDatabaseConnector();
