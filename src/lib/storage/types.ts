import type {
  ForecastRun,
  Granularity,
  LocationPoint,
  ProviderId,
  SnapshotSummary,
  TrackedLocationRecord,
  WeatherDataPoint,
} from "@/lib/domain/types";

export interface SaveSnapshotInput {
  locationKey: string;
  providerId: ProviderId;
  granularity: Granularity;
  issuedAt: string;
  capturedAt?: string;
  points: WeatherDataPoint[];
}

/**
 * Storage contract for persisted forecast snapshots.
 * Implemented locally by `SqliteSnapshotStore` and mirrored by `CustomDatabaseConnector`
 * as a template for future external database backends (Postgres, TimescaleDB, ClickHouse, etc.).
 */
export interface SnapshotStore {
  saveSnapshot(input: SaveSnapshotInput): SnapshotSummary;
  listRuns(
    locationKey: string,
    providerId: ProviderId,
    granularity: Granularity,
    limit?: number
  ): ForecastRun[];
  listSnapshotSummaries(locationKey?: string, limit?: number): SnapshotSummary[];
  countSnapshots(locationKey: string, providerId?: ProviderId): number;
  trackLocation(location: LocationPoint): TrackedLocationRecord;
  untrackLocation(locationKey: string): void;
  isTracked(locationKey: string): boolean;
  listTrackedLocations(): TrackedLocationRecord[];
  markLocationPolled(locationKey: string, polledAtIso: string): void;
}
