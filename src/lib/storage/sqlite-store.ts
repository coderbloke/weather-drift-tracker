import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { makeLocationKey } from "@/lib/domain/locations";
import type {
  ForecastRun,
  Granularity,
  LocationPoint,
  ProviderId,
  SnapshotSummary,
  TrackedLocationRecord,
  WeatherDataPoint,
} from "@/lib/domain/types";
import type { SaveSnapshotInput, SnapshotStore } from "./types";

interface SnapshotRow {
  id: number;
  location_key: string;
  provider_id: string;
  granularity: string;
  issued_at: string;
  captured_at: string;
  payload_json: string;
  point_count: number;
}

interface TrackedLocationRow {
  location_key: string;
  name: string;
  country: string | null;
  admin1: string | null;
  latitude: number;
  longitude: number;
  timezone: string | null;
  created_at: string;
  last_polled_at: string | null;
  snapshot_count: number;
}

function formatSnapshotLabel(issuedAt: string, leadDays: number): string {
  const dt = new Date(issuedAt);
  const timePart = Number.isNaN(dt.getTime())
    ? issuedAt.slice(0, 16)
    : `${dt.toISOString().slice(5, 10)} ${dt.toISOString().slice(11, 16)} UTC`;
  if (leadDays < 0.08) {
    return `Snapshot ${timePart} (Latest)`;
  }
  if (leadDays < 1) {
    const hours = Math.max(1, Math.round(leadDays * 24));
    return `Snapshot ${timePart} (-${hours}h)`;
  }
  return `Snapshot ${timePart} (D-${leadDays.toFixed(1)})`;
}

export class SqliteSnapshotStore implements SnapshotStore {
  private readonly db: DatabaseSync;

  constructor(dbPath?: string) {
    const resolvedPath =
      dbPath ??
      process.env.SNAPSHOT_DB_PATH ??
      path.join(process.cwd(), "data", "snapshots.db");

    if (resolvedPath !== ":memory:") {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }

    this.db = new DatabaseSync(resolvedPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS tracked_locations (
        location_key TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        country TEXT,
        admin1 TEXT,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        timezone TEXT,
        created_at TEXT NOT NULL,
        last_polled_at TEXT
      );

      CREATE TABLE IF NOT EXISTS forecast_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        location_key TEXT NOT NULL,
        provider_id TEXT NOT NULL,
        granularity TEXT NOT NULL,
        issued_at TEXT NOT NULL,
        captured_at TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        point_count INTEGER NOT NULL,
        UNIQUE(location_key, provider_id, granularity, issued_at)
      );

      CREATE INDEX IF NOT EXISTS idx_snapshots_lookup
        ON forecast_snapshots(location_key, provider_id, granularity, issued_at DESC);
    `);
  }

  saveSnapshot(input: SaveSnapshotInput): SnapshotSummary {
    const capturedAt = input.capturedAt ?? new Date().toISOString();
    const payloadJson = JSON.stringify(input.points);
    const pointCount = input.points.length;

    const upsert = this.db.prepare(`
      INSERT INTO forecast_snapshots (
        location_key, provider_id, granularity, issued_at, captured_at, payload_json, point_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(location_key, provider_id, granularity, issued_at)
      DO UPDATE SET
        captured_at = excluded.captured_at,
        payload_json = excluded.payload_json,
        point_count = excluded.point_count
    `);

    upsert.run(
      input.locationKey,
      input.providerId,
      input.granularity,
      input.issuedAt,
      capturedAt,
      payloadJson,
      pointCount
    );

    const row = this.db
      .prepare(
        `
        SELECT id, location_key, provider_id, granularity, issued_at, captured_at, point_count
        FROM forecast_snapshots
        WHERE location_key = ? AND provider_id = ? AND granularity = ? AND issued_at = ?
      `
      )
      .get(
        input.locationKey,
        input.providerId,
        input.granularity,
        input.issuedAt
      ) as Omit<SnapshotRow, "payload_json">;

    return {
      id: row.id,
      locationKey: row.location_key,
      providerId: row.provider_id as ProviderId,
      granularity: row.granularity as Granularity,
      issuedAt: row.issued_at,
      capturedAt: row.captured_at,
      pointCount: row.point_count,
    };
  }

  listRuns(
    locationKey: string,
    providerId: ProviderId,
    granularity: Granularity,
    limit = 24
  ): ForecastRun[] {
    const rows = this.db
      .prepare(
        `
        SELECT id, location_key, provider_id, granularity, issued_at, captured_at, payload_json, point_count
        FROM forecast_snapshots
        WHERE location_key = ? AND provider_id = ? AND granularity = ?
        ORDER BY issued_at DESC
        LIMIT ?
      `
      )
      .all(locationKey, providerId, granularity, limit) as unknown as SnapshotRow[];

    const nowMs = Date.now();
    const runs: ForecastRun[] = rows.map((row) => {
      let points: WeatherDataPoint[] = [];
      try {
        points = JSON.parse(row.payload_json) as WeatherDataPoint[];
      } catch {
        points = [];
      }
      const issuedMs = Date.parse(row.issued_at);
      const rawLeadDays = Number.isNaN(issuedMs)
        ? 0
        : Math.max(0, (nowMs - issuedMs) / (1000 * 60 * 60 * 24));
      const leadDays = Number(rawLeadDays.toFixed(3));

      return {
        runId: `snap-${row.id}`,
        label: formatSnapshotLabel(row.issued_at, leadDays),
        providerId: row.provider_id as ProviderId,
        leadDays,
        issuedAt: row.issued_at,
        sourceKind: "sqlite_snapshot",
        points,
      };
    });

    // Return oldest -> newest (highest leadDays -> lowest leadDays)
    return runs.sort((a, b) => b.leadDays - a.leadDays);
  }

  listSnapshotSummaries(locationKey?: string, limit = 50): SnapshotSummary[] {
    const rows = locationKey
      ? (this.db
          .prepare(
            `
            SELECT id, location_key, provider_id, granularity, issued_at, captured_at, point_count
            FROM forecast_snapshots
            WHERE location_key = ?
            ORDER BY captured_at DESC
            LIMIT ?
          `
          )
          .all(locationKey, limit) as unknown as Array<
          Omit<SnapshotRow, "payload_json">
        >)
      : (this.db
          .prepare(
            `
            SELECT id, location_key, provider_id, granularity, issued_at, captured_at, point_count
            FROM forecast_snapshots
            ORDER BY captured_at DESC
            LIMIT ?
          `
          )
          .all(limit) as unknown as Array<Omit<SnapshotRow, "payload_json">>);

    return rows.map((row) => ({
      id: row.id,
      locationKey: row.location_key,
      providerId: row.provider_id as ProviderId,
      granularity: row.granularity as Granularity,
      issuedAt: row.issued_at,
      capturedAt: row.captured_at,
      pointCount: row.point_count,
    }));
  }

  countSnapshots(locationKey: string, providerId?: ProviderId): number {
    const row = providerId
      ? (this.db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM forecast_snapshots WHERE location_key = ? AND provider_id = ?`
          )
          .get(locationKey, providerId) as { cnt: number })
      : (this.db
          .prepare(
            `SELECT COUNT(*) AS cnt FROM forecast_snapshots WHERE location_key = ?`
          )
          .get(locationKey) as { cnt: number });
    return row?.cnt ?? 0;
  }

  trackLocation(location: LocationPoint): TrackedLocationRecord {
    const locationKey = makeLocationKey(location.latitude, location.longitude);
    const createdAt = new Date().toISOString();

    this.db
      .prepare(
        `
        INSERT INTO tracked_locations (
          location_key, name, country, admin1, latitude, longitude, timezone, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(location_key) DO UPDATE SET
          name = excluded.name,
          country = excluded.country,
          admin1 = excluded.admin1,
          timezone = COALESCE(excluded.timezone, tracked_locations.timezone)
      `
      )
      .run(
        locationKey,
        location.name,
        location.country ?? null,
        location.admin1 ?? null,
        location.latitude,
        location.longitude,
        location.timezone ?? null,
        createdAt
      );

    const record = this.listTrackedLocations().find(
      (loc) => loc.locationKey === locationKey
    );
    return (
      record ?? {
        locationKey,
        name: location.name,
        country: location.country,
        admin1: location.admin1,
        latitude: location.latitude,
        longitude: location.longitude,
        timezone: location.timezone,
        createdAt,
        lastPolledAt: null,
        snapshotCount: 0,
      }
    );
  }

  untrackLocation(locationKey: string): void {
    this.db
      .prepare(`DELETE FROM tracked_locations WHERE location_key = ?`)
      .run(locationKey);
  }

  isTracked(locationKey: string): boolean {
    const row = this.db
      .prepare(`SELECT 1 AS found FROM tracked_locations WHERE location_key = ?`)
      .get(locationKey) as { found?: number } | undefined;
    return Boolean(row?.found);
  }

  listTrackedLocations(): TrackedLocationRecord[] {
    const rows = this.db
      .prepare(
        `
        SELECT
          t.location_key,
          t.name,
          t.country,
          t.admin1,
          t.latitude,
          t.longitude,
          t.timezone,
          t.created_at,
          t.last_polled_at,
          (
            SELECT COUNT(*)
            FROM forecast_snapshots s
            WHERE s.location_key = t.location_key
          ) AS snapshot_count
        FROM tracked_locations t
        ORDER BY t.created_at DESC
      `
      )
      .all() as unknown as TrackedLocationRow[];

    return rows.map((row) => ({
      locationKey: row.location_key,
      name: row.name,
      country: row.country ?? undefined,
      admin1: row.admin1 ?? undefined,
      latitude: row.latitude,
      longitude: row.longitude,
      timezone: row.timezone ?? undefined,
      createdAt: row.created_at,
      lastPolledAt: row.last_polled_at,
      snapshotCount: row.snapshot_count,
    }));
  }

  markLocationPolled(locationKey: string, polledAtIso: string): void {
    this.db
      .prepare(
        `UPDATE tracked_locations SET last_polled_at = ? WHERE location_key = ?`
      )
      .run(polledAtIso, locationKey);
  }

  close(): void {
    this.db.close();
  }
}

const globalForStore = globalThis as unknown as {
  __weatherDriftSnapshotStore?: SqliteSnapshotStore;
};

export function getSqliteSnapshotStore(): SqliteSnapshotStore {
  if (!globalForStore.__weatherDriftSnapshotStore) {
    globalForStore.__weatherDriftSnapshotStore = new SqliteSnapshotStore();
  }
  return globalForStore.__weatherDriftSnapshotStore;
}
